# EEG and EMG ingestion

EEG is electroencephalography; EMG is electromyography. Canonical
units are microvolts (uV) with sampling rate in Hz and named channels:
10-20 scalp labels such as TP9, AF7, AF8, TP10 for EEG, muscle sites
for EMG. BrainFlow is the reference acquisition layer for supported
boards (Muse, OpenBCI Cyton/Ganglion/Galea, and others); it returns
EXG channels in uV where possible. Export CSV from the board software
and import here, or feed the same channel arrays programmatically.

Features: EEG relative band power for delta 0.5-4 Hz, theta 4-8,
alpha 8-13, beta 13-30, gamma 30-45; EMG RMS, mean absolute value,
peak-to-peak, zero-crossing rate; artifact flags for extreme
amplitude. Game controls map alpha relative power to relaxation,
beta relative power to focus, and EMG RMS to contraction with a
configurable trigger threshold.

Limits: feature extraction for generation, learning, accessibility,
and game input. Not medical diagnosis, not seizure detection, not
mind reading. Raw biosignals are sensitive data: local by default,
export only by explicit user action, label source and consent.
