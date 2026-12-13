# Voice models in Polyglot Procedural Engine (v3.9.0)

What is new and why: characters and worlds need voices that belong to
their owners. PPE now carries a voice model registry with Kindling,
the Aries Drake Hilton synthesized voice, as the default character and
world voice, labeled synthesized everywhere it renders. Anyone can
upload their own voice model and assign it per character or per world.

## Format: .ppevoice.json (ppe-voice/1)
Fields: id (slug), name, owner, renderer
(kindling-learned | parametric | host), synthesized label, consent
(subject and rightsBasis required, uploads without consent metadata
are rejected), identity vector, vocal range, controls (dynamics,
breathiness, vibrato, belt, whisper, legato, pitch shift), languages,
optional local host model reference. Remote URLs are rejected.
Kindling voice-character JSON converts automatically. Uploads are
capped at 2 MB and stay local: parsed in memory, persisted only to
caller storage (demo uses localStorage), never transmitted.

## Resolution
Character assignment wins, then world assignment, then the Kindling
default. The default cannot be removed or overwritten by another owner.

## Rendering scope, honest
Browser playback renders parametrically from the descriptor and says
so in its label. Full Kindling learned rendering runs through the
Kindling host renderer using the same descriptor (host.modelRef
kindling:voice_aries); proof videos are narrated that way.
