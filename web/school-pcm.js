class SchoolPcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(960); // 40 ms at 24 kHz
    this.used = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const raw of input) {
      const sample = Math.max(-1, Math.min(1, raw));
      this.frame[this.used++] = Math.round(sample * (sample < 0 ? 32768 : 32767));
      if (this.used === this.frame.length) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
        this.frame = new Int16Array(960);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor('school-pcm', SchoolPcm);
