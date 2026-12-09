// @vitest-environment jsdom
import { afterEach, describe, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { dom as domEnv } from '@harnessed-ts/dom'
import { Harness, testId } from '@harnessed-ts/core'
import '@harnessed-ts/should/register'
import { RailyardHarness } from '@railyard-ts/test-support'

/** A component harness: a subclass with its own host. */
@Harness({ host: testId('solve-status') })
class StatusHarness extends RailyardHarness {}

const dom = () => domEnv({ user: userEvent.setup() })

const show = (html: string) => {
  document.body.innerHTML = html
}

describe('RailyardHarness', () => {
  afterEach(() => show(''))

  it('reads the state and the text of the host of a subclass', async () => {
    show('<span data-testid="solve-status" data-state="optimal"> Optimal </span>')
    const status = new StatusHarness(dom())
    await status.state.should.equal('optimal')
    await status.text.should.equal('Optimal')
  })

  it('gives null for a host with no state', async () => {
    show('<span data-testid="solve-status">Optimal</span>')
    await new StatusHarness(dom()).state.should.be.null()
  })

  it('reads any host with `at`, and is absent when the host is not there', async () => {
    show('<output data-testid="why-not" data-state="infeasible">No plan</output>')
    await RailyardHarness.at(dom(), testId('why-not')).state.should.equal('infeasible')
    await RailyardHarness.at(dom(), testId('model')).should.be.absent()
  })
})
