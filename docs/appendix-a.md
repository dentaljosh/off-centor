# Appendix A: Mathematical Specification and Worked Calculations

This document reproduces the mathematical specification from the manuscript supplement. All outputs in the main text are reproducible from the equations below.

## A.1 Notation and Equations

Let p₀ = community prevalence prior (Node 1). Define logit and inverse-logit:

```
L₀ = logit(p₀) = ln[p₀ / (1 − p₀)]
σ(L) = 1 / (1 + e^(−L))
```

### Node 2 — Clinical signs (Fine 2012 log-odds coefficients):

```
L₂ = L₀ + 1.13·x_exudates
        + 0.79·x_lymph
        + 0.53·x_fever
        + 0.47·x_cough
        + 0.41·x_(age 3-14)
        − 0.36·x_(age ≥45)
```

### Node 3 — Household contact:

```
L₃ = L₂ + ln(LR_HH)
  where LR_HH = 1.9 (suspected) or 2.66 (confirmed; 1.9 × 1.4)
```

### Node 4 — Cross-household GI (applied only if pediatric contact has GI symptoms):

```
L₄ = L₃ + ln(LR_GI)
  where LR_GI = 1.5 (base; range 1.0–3.0)
```

### Node 5 — RADT result:

```
L₅ = L₄ + ln(LR_RADT)
  where LR_RADT is stratum-specific:
    McIsaac ≤2: LR+ = 32.6, LR− = 0.26
    McIsaac  3: LR+ = 20.8, LR− = 0.16
    McIsaac ≥4: LR+ = 12.0, LR− = 0.11
```

All final probabilities: **p = σ(L)**

## A.2 Scenario Calculations (All Verified Computationally)

All three scenarios assume an adult aged 15–44; no McIsaac age adjustment term is applied.

### Scenario A: Score 1, no epi context, endemic (p₀ = 0.10)

1. L₀ = logit(0.10) = ln(0.10/0.90) = −2.197
2. Clinical (cough only, β = 0.47): L₂ = −2.197 + 0.47 = −1.727 → σ = 15.1%
3. No epi adjustment: L₄ = −1.727, pre-test = 15.1%
4. RADT+ (low stratum, LR+ 32.6): L₅ = −1.727 + ln(32.6) = −1.727 + 3.484 = 1.757 → σ = 85.3%
5. RADT− (low stratum, LR− 0.26): L₅ = −1.727 + ln(0.26) = −1.727 − 1.347 = −3.074 → σ = 4.4%

### Scenario B: Score 1, suspected pediatric contact, outbreak (p₀ = 0.22)

1. L₀ = logit(0.22) = ln(0.22/0.78) = −1.266
2. Clinical (cough only, β = 0.47): L₂ = −1.266 + 0.47 = −0.796 → σ = 31.1%
3. Household suspected (LR 1.9): L₃ = −0.796 + ln(1.9) = −0.796 + 0.642 = −0.154 → σ = 46.2%
4. No GI symptoms: L₄ = −0.154, pre-test = 46.2%
5. RADT+ (low, LR+ 32.6): L₅ = −0.154 + 3.484 = 3.330 → σ = 96.5%
6. RADT− (low, LR− 0.26): L₅ = −0.154 − 1.347 = −1.501 → σ = 18.2%

### Scenario C: Score 1, confirmed pediatric contact + vomiting, outbreak (p₀ = 0.22)

1. L₀ = −1.266, L₂ = −0.796 → σ = 31.1% (same as B through Node 2)
2. Household confirmed (LR 2.66 = 1.9 × 1.4): L₃ = −0.796 + ln(2.66) = −0.796 + 0.978 = 0.182 → σ = 54.5%
3. Cross-household GI vomiting (LR 1.5): L₄ = 0.182 + ln(1.5) = 0.182 + 0.405 = 0.587 → σ = 64.3%
4. RADT+ (low, LR+ 32.6): L₅ = 0.587 + 3.484 = 4.071 → σ = 98.3%
5. RADT− (low, LR− 0.26): L₅ = 0.587 − 1.347 = −0.760 → σ = 31.9%

## Sensitivity Analysis — Prior-Elicited Parameters

Holding Scenario B conditions fixed:

- **Household contact LR+** from 1.5 to 3.5: pre-test probability shifts from 40% to 61%
- **Cross-household GI inference LR+** from 1.0 to 3.0: pre-test probability shifts from 46% to 72%
- **Confirmed contact multiplier** from 1.0 to 2.5: pre-test probability shifts from 46% to 68%

Post-RADT+ envelope across sweeps: 96–99% (owing to the high LR+ in the low stratum).
Post-RADT− envelope across sweeps: 15–40% (clinically relevant to the backup culture decision in children).

## Pooled vs Stratified RADT LRs

For comparison, applying pooled meta-analytic RADT LRs (LR+ ≈ 16, LR− ≈ 0.14) to Scenario A (pre-test 15.1%) yields post-RADT+ 74% and post-RADT− 2.4%, versus 85% and 4.4% using the stratum-specific LRs from Cohen 2012. The stratified approach is used throughout the framework to correct for spectrum bias.
