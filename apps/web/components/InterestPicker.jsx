import Icon from './Icon'
import { interests } from '../utils/interests'
import '../styles/interests.css'
export default function InterestPicker({ choices, setSelected }) {
  return (
    <div className="interests">
      {interests.map((choice) => {
        const picked = choices.includes(choice)
        return (
          <button
            type="button"
            key={choice.name}
            style={{ '--shade': choice.color }}
            aria-pressed={picked}
            onClick={() =>
              setSelected(picked ? choices.filter((entry) => entry !== choice) : [...choices, choice])
            }
          >
            <span>
              <Icon name={picked ? 'check' : choice.icon} />
            </span>
            {choice.name}
          </button>
        )
      })}
    </div>
  )
}
