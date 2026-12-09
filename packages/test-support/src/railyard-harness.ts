import { ComponentHarness, Harness, testId } from '@harnessed-ts/core'
import type { EnvConfig, Selector } from '@harnessed-ts/core'

/**
 * The base of the Railyard harnesses. Each component harness extends it and sets its own host
 * with `@Harness({ host })`. The base reads the state of the host (its `data-state` attribute)
 * and its text.
 *
 * The base itself finds `data-test-railyard` (or the test id attribute of the driver).
 * `RailyardHarness.at(env, selector)` reads any element.
 */
@Harness({ host: testId('railyard') })
export class RailyardHarness extends ComponentHarness {
  /** A harness of this class on the element of `host`, in place of the host of the class. */
  static at<T extends RailyardHarness>(
    this: new (env: EnvConfig, parentScope?: readonly Selector[]) => T,
    env: EnvConfig,
    host: Selector,
    parentScope: readonly Selector[] = [],
  ): T {
    const harness = new this(env, parentScope)
    harness._scope = [...parentScope, host]
    return harness
  }

  /** The `data-state` attribute of the host, or null. */
  async state(): Promise<string | null> {
    return this.self.attribute('data-state')
  }

  /** The text of the host, without the white space at the ends. */
  async text(): Promise<string> {
    return (await this.self.text()).trim()
  }
}
