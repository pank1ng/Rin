import { describe, expect, test } from 'bun:test'
import {
  machineBootFrame, MACHINE_BOOT_END, MACHINE_COMMAND, MACHINE_HANDOFF_START, MACHINE_PUSH_START, MACHINE_STEPS
} from '../src/components/basement/basement_machine_boot'
import { moveArcadeSelection, TERMINAL_ROW } from '../src/components/basement/basement_arcade_catalog'

describe('shared MACHINE launch clock', () => {
  test('the command is typed with no logs or camera movement until complete', () => {
    expect(machineBootFrame(0).command).toBe('')
    const typing = machineBootFrame(640)
    expect(typing.command.length).toBeGreaterThan(0)
    expect(typing.command.length).toBeLessThan(MACHINE_COMMAND.length)
    expect(typing.push).toBe(0)
    expect(typing.lines).toBe(0)
    expect(machineBootFrame(MACHINE_PUSH_START - 1).command).toBe(MACHINE_COMMAND)
    expect(machineBootFrame(MACHINE_PUSH_START).lines).toBe(1)
  })

  test('the handoff follows the push and finishes on the same frame as the boot', () => {
    expect(machineBootFrame(MACHINE_HANDOFF_START - 1).handoff).toBe(0)
    const before = machineBootFrame(MACHINE_BOOT_END - 20)
    expect(before.lines).toBe(MACHINE_STEPS.length)
    expect(before.push).toBeGreaterThan(.95)
    expect(before.done).toBe(false)
    const end = machineBootFrame(MACHINE_BOOT_END)
    expect([end.percent, end.push, end.handoff, end.done]).toEqual([100, 1, 1, true])
  })

  test('the terminal item is reachable from CLOSE and returns left to CLOSE', () => {
    const terminal = moveArcadeSelection({ row: 0, source: false }, 'right')
    expect(terminal).toEqual({ row: TERMINAL_ROW, source: false })
    expect(moveArcadeSelection(terminal, 'left')).toEqual({ row: 0, source: false })
  })

  test('the geometric roll fills the viewport before 3D is removed', () => {
    const mid = machineBootFrame(MACHINE_HANDOFF_START + 180).handoff
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    const covered = machineBootFrame(MACHINE_BOOT_END - 60)
    expect(covered.handoff).toBe(1)
    expect(covered.done).toBe(false)
  })
})
