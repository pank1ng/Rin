import { machineBootFrame, MACHINE_BOOT_TITLE, MACHINE_PROMPT, MACHINE_STEPS } from './basement_machine_boot'

export function BasementMachineBootView({ elapsed, onSkip, skipLabel }: {
  elapsed: number; onSkip?: () => void; skipLabel?: string
}) {
  const frame = machineBootFrame(elapsed)
  return (
    <div className="soy-terminal__startup">
      <p role={onSkip ? 'status' : undefined}>{MACHINE_BOOT_TITLE}</p>
      <div className="soy-terminal__transcript" aria-hidden="true">
        <div><b>{MACHINE_PROMPT}</b><code>{frame.command}</code>{frame.cursor && <i />}</div>
        {MACHINE_STEPS.slice(0, frame.lines).map((line, index) => (
          <div key={line} className="soy-terminal__step"><span>[0{index + 1}]</span><code>{line}</code><b>OK</b></div>
        ))}
      </div>
      {!!frame.lines && <div className="soy-terminal__progress" aria-hidden="true"><span style={{ width: frame.percent + '%' }} /><code>{frame.percent}%</code></div>}
      {onSkip && <button type="button" onClick={onSkip}>{skipLabel} ↗</button>}
    </div>
  )
}
