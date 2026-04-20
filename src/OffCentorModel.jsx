import { useState, useCallback } from "react";

// ── Fine 2012 log-odds coefficients (β values) ──────────────────────────────
const BETA = {
  intercept: -2.3,        // calibrated to ~10% base rate at score 0
  exudates: 1.13,
  lymphadenopathy: 0.79,
  fever: 0.53,
  noCough: 0.47,
  age3to14: 0.41,         // McIsaac age adjustment
  age45plus: -0.36,
};

// ── RADT score-stratified likelihood ratios (Cohen 2012) ────────────────────
const RADT_LR = {
  low:  { pos: 32.6, neg: 0.26 },
  mid:  { pos: 20.8, neg: 0.16 },
  high: { pos: 12.0, neg: 0.11 },
};

function logistic(x) { return 1 / (1 + Math.exp(-x)); }

function oddsToProb(odds) { return odds / (1 + odds); }
function probToOdds(p) { return p / (1 - p); }

function applyLR(prior, lr) {
  return oddsToProb(probToOdds(prior) * lr);
}

export default function OffCentorModel() {
  // ── Clinical signs ───────────────────────────────────────────────────────
  const [exudates, setExudates] = useState(false);
  const [lymph, setLymph] = useState(false);
  const [fever, setFever] = useState(false);
  const [noCough, setNoCough] = useState(true);
  const [ageGroup, setAgeGroup] = useState("15-44");

  // ── Household / epidemiological context ─────────────────────────────────
  const [householdContact, setHouseholdContact] = useState(true);
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [pediatricContact, setPediatricContact] = useState(true);

  // ── Child GI symptoms ────────────────────────────────────────────────────
  const [childHasGI, setChildHasGI] = useState(true);

  // ── Community prior (gap area — slider) ─────────────────────────────────
  const [communityPrevalence, setCommunityPrevalence] = useState(0.22);

  // ── RADT result ──────────────────────────────────────────────────────────
  const [radtResult, setRadtResult] = useState("not_done");

  // ── Sensitivity analysis sliders for gap areas ───────────────────────────
  const [householdLR, setHouseholdLR] = useState(1.9);      // Walsh CPR base (Ebell 2000)
  const [giContactLR, setGiContactLR] = useState(1.5);      // Appendix A base; no direct data

  // ── MODEL ────────────────────────────────────────────────────────────────
  const compute = useCallback(() => {
    // Step 1: Base prior from community prevalence (symptomatic presenter).
    // Per Appendix A, p₀ is taken directly from the local RLPP-informed prior
    // (Fine 2011). The slider sets p₀ in the same range as the paper's scenarios.
    const basePrior = communityPrevalence;

    // Step 2: Clinical score → logistic model (Fine 2012 β)
    let logit = Math.log(basePrior / (1 - basePrior));
    if (exudates) logit += BETA.exudates;
    if (lymph) logit += BETA.lymphadenopathy;
    if (fever) logit += BETA.fever;
    if (noCough) logit += BETA.noCough;
    if (ageGroup === "3-14") logit += BETA.age3to14;
    if (ageGroup === "45+") logit += BETA.age45plus;

    let p = logistic(logit);

    // Step 3: Household contact adjustment
    if (householdContact) {
      const lr = contactConfirmed ? householdLR * 1.4 : householdLR;
      p = applyLR(p, lr);
    }

    // Step 4: Pediatric contact with GI symptoms (cross-household inference — gap area).
    // Per Appendix A, L₄ = L₃ + ln(LR_GI) with LR_GI set by the slider (base 1.5,
    // range 1.0–3.0). The child-specific Igarashi/Shaikh LRs shown in the UI
    // characterize the child's own GAS probability and are informational only;
    // they do not modulate the adult-facing inference.
    if (pediatricContact && childHasGI) {
      p = applyLR(p, giContactLR);
    }

    const preTestProb = Math.min(p, 0.95);

    // Step 5: RADT result
    // Determine stratum from clinical score for stratified LRs
    const clinScore = (exudates?1:0)+(lymph?1:0)+(fever?1:0)+(noCough?1:0)+
      (ageGroup==="3-14"?1:0)+(ageGroup==="45+"?-1:0);
    const stratum = clinScore <= 2 ? "low" : clinScore === 3 ? "mid" : "high";
    const lrs = RADT_LR[stratum];

    let postTestProb = preTestProb;
    if (radtResult === "positive") postTestProb = applyLR(preTestProb, lrs.pos);
    if (radtResult === "negative") postTestProb = applyLR(preTestProb, lrs.neg);

    // Off-Centor score (integer summary)
    const offCentorScore = clinScore +
      (householdContact ? (contactConfirmed ? 3 : 2) : 0) +
      (communityPrevalence >= 0.25 ? 1 : 0) +
      (pediatricContact ? 1 : 0) +
      (pediatricContact && childHasGI ? 1 : 0);

    return { basePrior, preTestProb, postTestProb, clinScore, stratum, offCentorScore };
  }, [exudates, lymph, fever, noCough, ageGroup, householdContact, contactConfirmed,
      pediatricContact, childHasGI,
      communityPrevalence, radtResult, householdLR, giContactLR]);

  const result = compute();

  const pct = (p) => `${(p * 100).toFixed(1)}%`;

  const probColor = (p) => {
    if (p < 0.15) return "#22c55e";
    if (p < 0.35) return "#f59e0b";
    if (p < 0.60) return "#f97316";
    return "#ef4444";
  };

  const recommendation = (p, radt) => {
    if (radt === "positive" && p >= 0.6) return { text: "Treat", color: "#ef4444", sub: "Post-test probability sufficient for antibiotic therapy" };
    if (radt === "negative" && p < 0.1) return { text: "No treatment", color: "#22c55e", sub: "Strep effectively ruled out" };
    if (radt === "negative" && p >= 0.1) return { text: "Consider throat culture", color: "#f59e0b", sub: "Negative RADT doesn't rule out at this pre-test probability" };
    if (p >= 0.5) return { text: "Test + likely treat", color: "#ef4444", sub: "High pre-test probability — test first, treat on positive" };
    if (p >= 0.25) return { text: "Test", color: "#f97316", sub: "Pre-test probability warrants RADT" };
    return { text: "Low suspicion", color: "#22c55e", sub: "Testing not routinely indicated" };
  };

  const rec = recommendation(result.postTestProb, radtResult);

  const Checkbox = ({ label, value, onChange, note }) => (
    <label className="flex items-start gap-3 cursor-pointer group">
      <div className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${value ? 'bg-blue-600 border-blue-600' : 'border-gray-400 group-hover:border-blue-400'}`}
        onClick={() => onChange(!value)}>
        {value && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>}
      </div>
      <div>
        <span className="text-sm text-gray-200">{label}</span>
        {note && <span className="text-xs text-gray-500 ml-2">({note})</span>}
      </div>
    </label>
  );

  const Section = ({ title, children, badge }) => (
    <div className="bg-gray-800 rounded-xl p-5 border border-gray-700">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">{title}</h3>
        {badge && <span className="text-xs bg-yellow-900 text-yellow-300 px-2 py-0.5 rounded-full">{badge}</span>}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );

  const Slider = ({ label, value, onChange, min, max, step, note }) => (
    <div>
      <div className="flex justify-between mb-1">
        <span className="text-xs text-gray-400">{label}</span>
        <span className="text-xs text-yellow-400 font-mono">{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="w-full accent-yellow-500" />
      {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
    </div>
  );

  return (
    <div style={{ fontFamily: "'Georgia', serif", background: "#0f1117", minHeight: "100vh", color: "#e2e8f0" }}>
      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)", borderBottom: "1px solid #334155", padding: "24px 32px" }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, color: "#f8fafc", margin: 0 }}>Off-Centor Score</h1>
            <span style={{ fontSize: 13, color: "#94a3b8", fontStyle: "italic" }}>Bayesian-Enhanced Streptococcal Pharyngitis Decision Model</span>
          </div>
          <p style={{ fontSize: 12, color: "#64748b", marginTop: 6, margin: "6px 0 0" }}>
            Based on Fine et al. 2012 (n=206,870) · Cohen 2012 PLoS One · Igarashi 2017 · Fine/Nizet/Mandl 2011 RLPP framework ·{" "}
            <span style={{ color: "#f59e0b" }}>⚠ Not validated — research prototype</span>
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "24px 16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* LEFT COLUMN */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Clinical Signs */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 16, marginTop: 0 }}>Clinical Signs</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Checkbox label="Tonsillar exudates" value={exudates} onChange={setExudates} note="β=1.13" />
              <Checkbox label="Anterior cervical lymphadenopathy" value={lymph} onChange={setLymph} note="β=0.79" />
              <Checkbox label="Fever history" value={fever} onChange={setFever} note="β=0.53" />
              <Checkbox label="Absence of cough" value={noCough} onChange={setNoCough} note="β=0.47" />
            </div>
            <div style={{ marginTop: 16 }}>
              <p style={{ fontSize: 12, color: "#94a3b8", marginBottom: 8, marginTop: 0 }}>Age group</p>
              <div style={{ display: "flex", gap: 8 }}>
                {["3-14", "15-44", "45+"].map(a => (
                  <button key={a} onClick={() => setAgeGroup(a)}
                    style={{ flex: 1, padding: "6px 0", borderRadius: 6, fontSize: 12, cursor: "pointer", border: "1px solid",
                      background: ageGroup === a ? "#3b82f6" : "#0f172a",
                      borderColor: ageGroup === a ? "#3b82f6" : "#475569",
                      color: ageGroup === a ? "white" : "#94a3b8" }}>
                    {a}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Epidemiological Context */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", margin: 0 }}>Epidemiological Context</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Checkbox label="Household contact with suspected/confirmed strep" value={householdContact} onChange={setHouseholdContact} />
              {householdContact && (
                <div style={{ marginLeft: 28, display: "flex", flexDirection: "column", gap: 8 }}>
                  <Checkbox label="Lab-confirmed (rapid or culture)" value={contactConfirmed} onChange={setContactConfirmed} />
                  <Checkbox label="Contact is a child (pediatric reservoir)" value={pediatricContact} onChange={setPediatricContact} />
                </div>
              )}
            </div>

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #334155" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>Community RADT positivity rate (RLPP)</span>
                <span style={{ fontSize: 12, color: "#60a5fa", fontFamily: "monospace" }}>{(communityPrevalence * 100).toFixed(0)}%</span>
              </div>
              <input type="range" min={0.05} max={0.50} step={0.01} value={communityPrevalence}
                onChange={e => setCommunityPrevalence(parseFloat(e.target.value))}
                style={{ width: "100%", accentColor: "#3b82f6" }} />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                <span style={{ fontSize: 10, color: "#475569" }}>Endemic (5%)</span>
                <span style={{ fontSize: 10, color: "#475569" }}>Active outbreak (50%)</span>
              </div>
              <p style={{ fontSize: 11, color: "#64748b", marginTop: 4, marginBottom: 0 }}>Fine et al. RLPP concept — no real-time surveillance feed exists yet</p>
            </div>
          </div>

          {/* Pediatric Contact GI */}
          {householdContact && pediatricContact && (
            <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #92400e" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", margin: 0 }}>Pediatric Contact — GI Symptoms</h3>
                <span style={{ fontSize: 10, background: "#78350f", color: "#fcd34d", padding: "2px 8px", borderRadius: 99 }}>Gap area</span>
              </div>
              <Checkbox label="Pediatric contact has GI symptoms" value={childHasGI} onChange={setChildHasGI} />
              {childHasGI && (
                <p style={{ fontSize: 11, color: "#64748b", marginTop: 10, marginBottom: 0 }}>
                  Applies the cross-household GI LR from the sensitivity slider (Appendix A, Node 4). The adult-facing inference is a single scalar; Igarashi/Shaikh child-specific symptom LRs characterize the child's own GAS probability and are not propagated here.
                </p>
              )}
            </div>
          )}

          {/* RADT Result */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 16, marginTop: 0 }}>RADT Result</h3>
            <div style={{ display: "flex", gap: 8 }}>
              {[["not_done","Not done"],["positive","Positive"],["negative","Negative"]].map(([v,l]) => (
                <button key={v} onClick={() => setRadtResult(v)}
                  style={{ flex: 1, padding: "8px 0", borderRadius: 6, fontSize: 12, cursor: "pointer", border: "1px solid",
                    background: radtResult === v ? (v==="positive"?"#dc2626":v==="negative"?"#16a34a":"#3b82f6") : "#0f172a",
                    borderColor: radtResult === v ? (v==="positive"?"#dc2626":v==="negative"?"#16a34a":"#3b82f6") : "#475569",
                    color: radtResult === v ? "white" : "#94a3b8" }}>
                  {l}
                </button>
              ))}
            </div>
            {radtResult !== "not_done" && (
              <p style={{ fontSize: 11, color: "#64748b", marginTop: 8, marginBottom: 0 }}>
                Using {result.stratum}-stratum LRs: LR+ {RADT_LR[result.stratum].pos}, LR− {RADT_LR[result.stratum].neg} (Cohen 2012 spectrum-bias correction)
              </p>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Main Result */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 24, border: `2px solid ${probColor(result.postTestProb)}` }}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>
                {radtResult === "not_done" ? "Pre-Test Probability" : "Post-Test Probability"}
              </div>
              <div style={{ fontSize: 56, fontWeight: 700, color: probColor(result.postTestProb), lineHeight: 1 }}>
                {pct(result.postTestProb)}
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>GAS pharyngitis</div>
            </div>

            {/* Probability bar */}
            <div style={{ background: "#0f172a", borderRadius: 8, height: 12, marginBottom: 20, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${result.postTestProb * 100}%`, background: probColor(result.postTestProb), borderRadius: 8, transition: "all 0.3s" }} />
            </div>

            {/* Recommendation */}
            <div style={{ background: "#0f172a", borderRadius: 8, padding: 16, textAlign: "center" }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: rec.color }}>{rec.text}</div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>{rec.sub}</div>
            </div>
          </div>

          {/* Probability Decomposition */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 16, marginTop: 0 }}>Probability Chain</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                ["Community prior", result.basePrior, "RLPP-adjusted base rate"],
                ["After clinical signs", (() => {
                  let logit = Math.log(result.basePrior / (1 - result.basePrior));
                  if (exudates) logit += BETA.exudates;
                  if (lymph) logit += BETA.lymphadenopathy;
                  if (fever) logit += BETA.fever;
                  if (noCough) logit += BETA.noCough;
                  if (ageGroup === "3-14") logit += BETA.age3to14;
                  if (ageGroup === "45+") logit += BETA.age45plus;
                  return Math.min(logistic(logit), 0.95);
                })(), "Fine 2012 log-odds model"],
                ["After household/epi", result.preTestProb, "Household LR, pediatric contact, GI symptoms"],
                ...(radtResult !== "not_done" ? [["After RADT", result.postTestProb, `LR${radtResult === "positive" ? "+" : "−"} = ${radtResult === "positive" ? RADT_LR[result.stratum].pos : RADT_LR[result.stratum].neg}`]] : []),
              ].map(([label, p, note]) => (
                <div key={label}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: "#e2e8f0" }}>{label}</span>
                    <span style={{ fontSize: 12, fontFamily: "monospace", color: probColor(p) }}>{pct(p)}</span>
                  </div>
                  <div style={{ background: "#0f172a", borderRadius: 4, height: 6, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${p * 100}%`, background: probColor(p), borderRadius: 4, transition: "all 0.3s" }} />
                  </div>
                  <div style={{ fontSize: 10, color: "#475569", marginTop: 2 }}>{note}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Off-Centor Score */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12, marginTop: 0 }}>Off-Centor Score™</h3>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span style={{ fontSize: 42, fontWeight: 700, color: "#60a5fa" }}>{result.offCentorScore}</span>
              <span style={{ fontSize: 13, color: "#64748b" }}>Clinical: {result.clinScore} + Epidemiological: {result.offCentorScore - result.clinScore}</span>
            </div>
            <p style={{ fontSize: 11, color: "#64748b", marginTop: 8, marginBottom: 0 }}>
              Note: integer score is a summary — use the probability chain above for clinical decisions
            </p>
          </div>

          {/* Sensitivity Analysis */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #92400e" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", margin: 0 }}>Sensitivity Analysis</h3>
              <span style={{ fontSize: 10, background: "#78350f", color: "#fcd34d", padding: "2px 8px", borderRadius: 99 }}>Prior elicitation required</span>
            </div>
            <p style={{ fontSize: 11, color: "#64748b", marginBottom: 12, marginTop: 0 }}>These parameters lack direct evidence. Adjust to explore model sensitivity.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <Slider
                label="Household contact LR (symptomatic adult in GAS household)"
                value={householdLR} onChange={setHouseholdLR}
                min={1.2} max={5.0} step={0.1}
                note="Literature range: 1.9 (Walsh CPR) to ~3.5 estimated. No direct measurement."
              />
              <Slider
                label="Cross-household GI symptom LR (pediatric GI → adult strep risk)"
                value={giContactLR} onChange={setGiContactLR}
                min={1.0} max={3.0} step={0.1}
                note="No published data. Biologically plausible. This is the novel gap."
              />
            </div>
          </div>

          {/* Citations */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 16, border: "1px solid #334155" }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10, marginTop: 0 }}>Key Sources</h3>
            <div style={{ fontSize: 10, color: "#475569", display: "flex", flexDirection: "column", gap: 4 }}>
              <div>Fine et al. (2012) <em>Arch Intern Med</em> n=206,870 — log-odds coefficients</div>
              <div>Cohen JF et al. (2012) <em>PLoS One</em> n=785 — spectrum-bias stratified LRs</div>
              <div>Igarashi et al. (2017) <em>Int J Gen Med</em> n=5,755 — pediatric GI LRs</div>
              <div>Shaikh et al. (2012) <em>J Pediatr</em> — vomiting LR+ 1.79</div>
              <div>Fine, Nizet & Mandl (2011) <em>Ann Intern Med</em> — RLPP framework</div>
              <div>Walsh CPR (Ebell 2000 <em>JAMA</em>) — household contact LR+ 1.9</div>
              <div>Enkel et al. (2024) <em>J Infect Dis</em> — household transmission review</div>
            </div>
          </div>

        </div>
      </div>

      <div style={{ textAlign: "center", padding: "16px 32px", borderTop: "1px solid #1e293b", fontSize: 11, color: "#334155" }}>
        Off-Centor Score™ · McIsaac-Ishal framework · Research prototype · Not validated · Not for clinical use
      </div>
    </div>
  );
}
