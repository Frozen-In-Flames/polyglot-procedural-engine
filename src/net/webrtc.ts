// WebRTC data-channel transport for the lockstep session. The peer
// connection is injected so tests use a fake channel and browsers pass
// a real RTCPeerConnection; signaling messages are plain JSON a host
// can carry over any channel (paste code, WebSocket, QR).
import type { InputPacket } from './session.js';
export interface DataChannelLike { readyState: string; send(data: string): void;
  onmessage: ((ev: { data: string }) => void) | null; onopen?: (() => void) | null; close(): void; }
export interface PeerLike { createDataChannel(label: string): DataChannelLike;
  ondatachannel: ((ev: { channel: DataChannelLike }) => void) | null;
  createOffer(): Promise<unknown>; createAnswer(): Promise<unknown>;
  setLocalDescription(d: unknown): Promise<void>; setRemoteDescription(d: unknown): Promise<void>;
  addIceCandidate(c: unknown): Promise<void>; localDescription: unknown;
  onicecandidate: ((ev: { candidate: unknown }) => void) | null; close(): void; }
export type SignalMessage = { kind: 'offer' | 'answer'; description: unknown } | { kind: 'ice'; candidate: unknown };
export const encodeSignal = (m: SignalMessage) => JSON.stringify(m);
export function decodeSignal(s: string): SignalMessage { const m = JSON.parse(s);
  if (!['offer', 'answer', 'ice'].includes(m.kind)) throw new Error('invalid signal message'); return m; }
export class WebRtcTransport {
  private channel: DataChannelLike | null = null;
  private handlers = new Set<(p: InputPacket) => void>();
  queued: InputPacket[] = [];
  constructor(private peer: PeerLike, private sendSignal: (m: SignalMessage) => void) {
    peer.onicecandidate = ev => { if (ev.candidate) sendSignal({ kind: 'ice', candidate: ev.candidate }); };
    peer.ondatachannel = ev => this.attach(ev.channel);
  }
  private attach(ch: DataChannelLike) { this.channel = ch;
    ch.onmessage = ev => { const p = JSON.parse(ev.data) as InputPacket; for (const h of this.handlers) h(p); };
    ch.onopen = () => { for (const p of this.queued.splice(0)) ch.send(JSON.stringify(p)); };
    if (ch.readyState === 'open') ch.onopen?.();
  }
  async offer() { this.attach(this.peer.createDataChannel('ppe-lockstep'));
    const d = await this.peer.createOffer(); await this.peer.setLocalDescription(d);
    this.sendSignal({ kind: 'offer', description: this.peer.localDescription ?? d }); }
  async accept(m: SignalMessage) {
    if (m.kind === 'ice') { await this.peer.addIceCandidate(m.candidate); return; }
    await this.peer.setRemoteDescription(m.description);
    if (m.kind === 'offer') { const d = await this.peer.createAnswer(); await this.peer.setLocalDescription(d);
      this.sendSignal({ kind: 'answer', description: this.peer.localDescription ?? d }); }
  }
  connect(fn: (p: InputPacket) => void) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  send(packet: InputPacket) { if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(packet));
    else this.queued.push(structuredClone(packet)); }
  get open() { return this.channel?.readyState === 'open'; }
  close() { this.channel?.close(); this.peer.close(); }
}
