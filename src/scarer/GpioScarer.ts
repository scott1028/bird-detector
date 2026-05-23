import type { IScarer } from '../types/index.js';
import { sleep } from '../utils/index.js';
import { GPIO_PIN, GPIO_PULSE_MS } from '../constants/index.js';

// GpioScarer: pulses a GPIO pin HIGH for a given duration to drive an actuator.
//
// Per project decision (option gamma), the software path is complete but
// no physical device is attached yet. We intentionally do NOT import `onoff`
// or `pigpio` at module top-level so this file can be loaded on PC without
// failing. The actual GPIO driver is dynamically imported only when trigger()
// runs, and only when SCARER=gpio is set on a Pi 5.
export class GpioScarer implements IScarer {
  private gpio?: { writeSync(v: 0 | 1): void; unexport(): void };

  constructor(
    private readonly pin: number = GPIO_PIN,
    private readonly pulseMs: number = GPIO_PULSE_MS,
  ) {}

  private async ensureGpio(): Promise<void> {
    if (this.gpio) return;
    try {
      // Dynamic import so PC builds don't need 'onoff' installed.
      // @ts-expect-error -- optional native dep, only present on Pi.
      const mod = await import('onoff');
      const Gpio = mod.Gpio;
      this.gpio = new Gpio(this.pin, 'out');
    } catch (err) {
      throw new Error(
        `GpioScarer requires the 'onoff' package on a Raspberry Pi. ` +
          `Install it on the target device with 'npm i onoff'. Original error: ${
            (err as Error).message
          }`,
      );
    }
  }

  async trigger(): Promise<void> {
    await this.ensureGpio();
    if (!this.gpio) return;
    this.gpio.writeSync(1);
    await sleep(this.pulseMs);
    this.gpio.writeSync(0);
    console.log(`[GpioScarer] pulsed pin ${this.pin} for ${this.pulseMs}ms`);
  }
}
