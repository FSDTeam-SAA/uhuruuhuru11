/* Converts the coach's voice from the device's sample rate to the 24 kHz mono 16-bit audio the animated coach needs. */
const outputRate = 24000;
/** 40 ms per message: small enough to add no noticeable delay, large enough not to flood the page. */
const chunkSamples = 960;

class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / outputRate;
    this.sum = 0;
    this.filled = 0;
    this.chunk = new Int16Array(chunkSamples);
    this.length = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      // Each output sample is the average of the input it covers, split exactly where two outputs meet.
      let left = 1;
      while (this.filled + left >= this.step) {
        const part = this.step - this.filled;
        this.push((this.sum + sample * part) / this.step);
        left -= part;
        this.sum = 0;
        this.filled = 0;
      }
      this.sum += sample * left;
      this.filled += left;
    }
    return true;
  }

  push(value) {
    this.chunk[this.length] = Math.max(-1, Math.min(1, value)) * 32767;
    this.length += 1;
    if (this.length < chunkSamples) return;
    this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
    this.chunk = new Int16Array(chunkSamples);
    this.length = 0;
  }
}

registerProcessor("pcm", PcmProcessor);
