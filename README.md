# Off-Centor: A Proposed Bayesian Framework for GAS Pharyngitis

Interactive implementation and source code for the probability framework described in:

> Ishal JS, Javdan OZ. *A Proposed Bayesian Framework for Incorporating Epidemiological Context into Streptococcal Pharyngitis Probability Estimation: Evidence Synthesis and Validation Study Protocol.* medRxiv preprint [YEAR]. DOI: [to be added at posting]

## ⚠️ Not for clinical use

This framework is a **research prototype, not a validated clinical decision rule**. It has not been tested on prospective patient data. Three model parameters are derived by prior elicitation and are explicitly labeled as assumptions. Model outputs are illustrative calculations under stated assumptions, not validated predictions.

**Do not use this tool to guide clinical decisions.** See the manuscript's Limitations section for a full accounting of structural assumptions and sources of error.

## What this repository contains

- **`src/OffCentorModel.jsx`** — React implementation of the full Bayesian probability chain with interactive sensitivity analysis sliders for the three prior-elicited gap parameters.
- **`docs/manuscript.pdf`** — The medRxiv preprint.
- **`docs/evidence-synthesis.pdf`** — Supporting evidence synthesis document (parameter source review).
- **`docs/appendix-a.md`** — Mathematical specification and worked calculations, extracted from the manuscript supplement.

## Model structure

Five sequential nodes propagate probability as log-odds:

1. **Community prior** — author-defined linear approximation from RLPP (Fine 2011)
2. **Clinical signs** — Fine 2012 log-odds coefficients, not equal-weight integers
3. **Household contact** — Walsh CPR LR+ 1.9, with prior-elicited confirmed-vs-suspected multiplier
4. **Cross-household GI inference** — prior-elicited LR+ 1.5 (novel, unstudied)
5. **RADT result** — Cohen 2012 score-stratified LRs correcting for spectrum bias

All equations are in Supplementary Appendix A of the manuscript.

## Running locally

```bash
npm install
npm run dev
```

Requires Node 18+. No backend; all computation runs client-side.

## Dependencies

- React 18
- Tailwind utility classes (core only, no compiler required)

## Citation

If you reference this framework or adapt it for research purposes, please cite the preprint. Validation attempts are welcomed; please get in touch via the corresponding author.

## License

MIT. See `LICENSE`.
