// Temporary CSS animation fallback. Supplied character assets are not in this repository.
export default function ProfessionalWalkers({ showFemale = true, showMale = true }) {
  if (!showFemale && !showMale) return null;
  return (
    <div className="pw-runner-lane" aria-label="Temporary animated professional silhouettes">
      {showFemale && <div className="pw-runner pw-runner--female" aria-hidden="true">
        <span className="pw-runner-shadow" />
        <span className="pw-runner-person pw-female-person" aria-hidden="true">
          <span className="pw-person-head" />
          <span className="pw-person-hair" />
          <span className="pw-person-body" />
          <span className="pw-person-arm pw-arm-one" />
          <span className="pw-person-arm pw-arm-two" />
          <span className="pw-person-leg pw-leg-one" />
          <span className="pw-person-leg pw-leg-two" />
          <span className="pw-person-bag">&#9632;</span>
        </span>
      </div>}
      {showMale && <div className="pw-runner pw-runner--male" aria-hidden="true">
        <span className="pw-runner-shadow" />
        <span className="pw-runner-person pw-male-person" aria-hidden="true">
          <span className="pw-person-head" />
          <span className="pw-person-body" />
          <span className="pw-person-arm pw-arm-one" />
          <span className="pw-person-arm pw-arm-two" />
          <span className="pw-person-leg pw-leg-one" />
          <span className="pw-person-leg pw-leg-two" />
          <span className="pw-person-bag">&#9632;</span>
        </span>
      </div>}
    </div>
  );
}
