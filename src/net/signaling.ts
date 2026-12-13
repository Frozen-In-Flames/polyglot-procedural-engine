// Paste-code WebRTC signaling: host/guest state machine over the
// WebRtcTransport. No signaling server required; codes are base64url
// JSON bundles (description + gathered ICE) a user can paste, scan,
// or send over any channel. Original PPE code.
import { WebRtcTransport, type PeerLike, type SignalMessage } from './webrtc.js';
import type { InputPacket } from './session.js';
export interface SignalBundle { format: 'ppe-signal/1'; role: 'host' | 'guest';
  description: unknown; candidates: unknown[]; createdAt: number; }
const b64url = (s: string) => {
  const b = typeof Buffer !== 'undefined' ? Buffer.from(s, 'utf8').toString('base64')
    : btoa(unescape(encodeURIComponent(s)));
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (s: string) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return typeof Buffer !== 'undefined' ? Buffer.from(b, 'base64').toString('utf8')
    : decodeURIComponent(escape(atob(b)));
};
export const encodeBundle = (b: SignalBundle) => 'PPE1.' + b64url(JSON.stringify(b));
export function decodeBundle(code: string): SignalBundle {
  const c = code.trim();
  if (!c.startsWith('PPE1.')) throw new Error('not a PPE signal code');
  const b = JSON.parse(unb64url(c.slice(5))) as SignalBundle;
  if (b.format !== 'ppe-signal/1' || !['host', 'guest'].includes(b.role) || !b.description)
    throw new Error('invalid PPE signal bundle');
  return b;
}
export type SignalingState = 'idle' | 'host-code-ready' | 'guest-code-ready'
  | 'connecting' | 'open' | 'closed';
export class PasteCodeSession {
  state: SignalingState = 'idle';
  transport: WebRtcTransport;
  private pending: SignalMessage[] = [];
  private description: unknown = null;
  private candidates: unknown[] = [];
  constructor(private peer: PeerLike, readonly role: 'host' | 'guest',
      private now: () => number = () => Date.now()) {
    this.transport = new WebRtcTransport(peer, m => {
      if (m.kind === 'ice') this.candidates.push(m.candidate);
      else this.description = m.description;
      this.pending.push(m);
    });
  }
  /** Host: create offer, return paste code. Guest: accept host code,
   * return answer paste code. ICE gathered so far rides in bundle. */
  async start(hostCode?: string): Promise<string> {
    if (this.role === 'host') {
      await this.transport.offer();
      this.state = 'host-code-ready';
    } else {
      if (!hostCode) throw new Error('guest needs host code');
      const b = decodeBundle(hostCode);
      if (b.role !== 'host') throw new Error('expected host code');
      await this.transport.accept({ kind: 'offer', description: b.description });
      for (const c of b.candidates) await this.transport.accept({ kind: 'ice', candidate: c });
      this.state = 'guest-code-ready';
    }
    return this.code();
  }
  code(): string {
    if (!this.description) throw new Error('no local description yet; call start first');
    return encodeBundle({ format: 'ppe-signal/1', role: this.role,
      description: this.description, candidates: [...this.candidates], createdAt: this.now() });
  }
  /** Host accepts guest answer code; both sides then connect. */
  async acceptRemote(code: string) {
    const b = decodeBundle(code);
    if (b.role === this.role) throw new Error(`expected ${this.role === 'host' ? 'guest' : 'host'} code`);
    await this.transport.accept({ kind: b.role === 'host' ? 'offer' : 'answer',
      description: b.description });
    for (const c of b.candidates) await this.transport.accept({ kind: 'ice', candidate: c });
    this.state = this.transport.open ? 'open' : 'connecting';
  }
  refreshState() { if (this.transport.open) this.state = 'open'; return this.state; }
  send(p: InputPacket) { this.transport.send(p); }
  onPacket(fn: (p: InputPacket) => void) { return this.transport.connect(fn); }
  close() { this.transport.close(); this.state = 'closed'; }
}
/** In-page loopback pair for demos/tests: two fake peers wired
 * together, exercising the exact paste-code flow without a network. */
export function loopbackPeerPair() {
  const make = (): any => ({ ondatachannel: null, onicecandidate: null,
    localDescription: null, _ch: null, _remote: null,
    createDataChannel(label: string) { const ch: any = { label, readyState: 'connecting',
      onmessage: null, onopen: null, _peer: null,
      send(data: string) { this._peer?.onmessage?.({ data }); }, close() { this.readyState = 'closed'; } };
      this._ch = ch; return ch; },
    async createOffer() { return { type: 'offer', sdp: 'loopback-offer' }; },
    async createAnswer() { return { type: 'answer', sdp: 'loopback-answer' }; },
    async setLocalDescription(d: unknown) { this.localDescription = d;
      this.onicecandidate?.({ candidate: { candidate: 'loopback-ice' } }); },
    async setRemoteDescription(_d: unknown) {},
    async addIceCandidate(_c: unknown) {},
    close() {} });
  const a = make(), b = make();
  const wire = () => { if (a._ch && !b._ch) { b._ch = { label: 'ppe-lockstep',
      readyState: 'connecting', onmessage: null, onopen: null, _peer: a._ch,
      send(data: string) { this._peer?.onmessage?.({ data }); }, close() { this.readyState = 'closed'; } };
      a._ch._peer = b._ch; b.ondatachannel?.({ channel: b._ch });
      a._ch.readyState = 'open'; b._ch.readyState = 'open';
      a._ch.onopen?.(); b._ch.onopen?.(); } };
  const origAccept = b.setRemoteDescription.bind(b);
  b.setRemoteDescription = async (d: unknown) => { await origAccept(d); wire(); };
  return { hostPeer: a as PeerLike, guestPeer: b as PeerLike, wire };
}
