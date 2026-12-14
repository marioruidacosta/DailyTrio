import { useEffect, useState } from 'react'
import { formatCountdown } from './format'

/** "Next puzzles in" with the time left as a large number, ticking once a second until [target]. */
export function Countdown({ target, now }: { target: Date; now: () => Date }) {
  const secondsLeft = () => Math.max(0, Math.floor((target.getTime() - now().getTime()) / 1000))
  const [remaining, setRemaining] = useState(secondsLeft)
  useEffect(() => {
    setRemaining(secondsLeft())
    const timer = setInterval(() => setRemaining(secondsLeft()), 1000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, now])
  return (
    <div className="countdown">
      <p className="soft">Next puzzles in</p>
      <p className="countdown-number">{formatCountdown(remaining)}</p>
    </div>
  )
}
