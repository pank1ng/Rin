export const MACHINE_COMMAND = 'cd /soy/machine'
export const MACHINE_BOOT_TITLE = 'SOY-VERSE // BOOTING MACHINE'
export const MACHINE_PROMPT = 'soy@basement:~ $ '
export const MACHINE_STEPS = [
  'resolve /soy/machine',
  'mount /soy/shared-content',
  'index 07 rooms · load local articles',
  'launch soyverse.machine'
] as const

const start = 360
const keyInterval = 58
const logInterval = 515
export const MACHINE_PUSH_START = start + MACHINE_COMMAND.length * keyInterval + 180
export const MACHINE_HANDOFF_START = 2830
export const MACHINE_BOOT_END = 3320

export function machineScreenRoll(elapsed: number) {
  const progress = Math.min(1, Math.max(0, (elapsed - MACHINE_HANDOFF_START) / (MACHINE_BOOT_END - MACHINE_HANDOFF_START - 65)))
  return progress * progress * (3 - 2 * progress)
}

export function machineBootFrame(elapsed: number) {
  const chars = Math.min(MACHINE_COMMAND.length, Math.max(0, Math.floor((elapsed - start) / keyInterval)))
  const lines = Math.min(MACHINE_STEPS.length, Math.max(0, 1 + Math.floor((elapsed - MACHINE_PUSH_START) / logInterval)))
  return {
    command: MACHINE_COMMAND.slice(0, chars),
    lines,
    cursor: chars < MACHINE_COMMAND.length || (lines === 0),
    percent: Math.min(100, Math.max(0, Math.round((elapsed - MACHINE_PUSH_START) / (MACHINE_BOOT_END - MACHINE_PUSH_START) * 100))),
    push: Math.min(1, Math.max(0, (elapsed - MACHINE_PUSH_START) / (MACHINE_BOOT_END - MACHINE_PUSH_START))),
    handoff: machineScreenRoll(elapsed),
    done: elapsed >= MACHINE_BOOT_END
  }
}
