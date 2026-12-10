// Shared wall-clock timeline keeps the audio handoff and model movement in sync.
export const VINYL_TRANSFER_MS = 2400
export const VINYL_REDUCED_TRANSFER_MS = 160

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

export function vinylTransferPose(progress: number) {
  const retreat = clamp((progress - .12) / .28)
  const load = clamp((progress - .40) / .60)
  const outgoing = ease((retreat - .11) / .72)
  const incoming = ease((load - .22) / .56)
  return {
    outgoing,
    incoming,
    // First lift the old record clear, then draw the new one out of its sleeve.
    oldVisible: progress >= .12 && progress < .4,
    newVisible: progress >= .4 && progress < 1,
    seated: progress < .12 || progress >= 1,
    oldHeight: ease(retreat / .25) * (1 - ease((retreat - .64) / .36)) * .132,
    newHeight: ease(load / .26) * (1 - ease((load - .65) / .35)) * .148
  }
}
