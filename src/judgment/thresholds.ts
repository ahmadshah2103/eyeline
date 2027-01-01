import type { PageArchetype } from "../types.js";
import type { JudgmentThresholds } from "./types.js";

export function thresholdsFor(archetype: PageArchetype, navDepth: number): JudgmentThresholds {
  const depthSlack = navDepth >= 2 ? 0.04 : 0;
  switch (archetype) {
    case "landing":
      return {
        dominanceTie: 1.18,
        entropyFlat: 0.92,
        latticeResidual: 0.38,
        railFragmentation: 0.62,
        typeInversions: 1,
        styleEntropy: 0.78,
        hickBits: 3.2,
        fittsIndex: 4.4,
        chromeToContent: 0.42,
        formFields: 8,
        graphDiameter: 6,
        primaryDepth: 3,
      };
    case "form_flow":
      return {
        dominanceTie: 1.16,
        entropyFlat: 0.9,
        latticeResidual: 0.36,
        railFragmentation: 0.58,
        typeInversions: 1,
        styleEntropy: 0.76,
        hickBits: 3.0,
        fittsIndex: 4.2,
        chromeToContent: 0.36,
        formFields: 7,
        graphDiameter: 5,
        primaryDepth: 2,
      };
    case "app_dashboard":
      return {
        dominanceTie: 1.08,
        entropyFlat: 0.97,
        latticeResidual: 0.52 + depthSlack,
        railFragmentation: 0.74,
        typeInversions: 1,
        styleEntropy: 0.88,
        hickBits: 4.2,
        fittsIndex: 5.0,
        chromeToContent: 0.52,
        formFields: 12,
        graphDiameter: 8,
        primaryDepth: 4,
      };
    case "article_docs":
      return {
        dominanceTie: 1.05,
        entropyFlat: 0.985,
        latticeResidual: 0.62 + depthSlack,
        railFragmentation: 0.82,
        typeInversions: 1,
        styleEntropy: 0.93,
        hickBits: 5.4,
        fittsIndex: 5.6,
        chromeToContent: 0.58,
        formFields: 10,
        graphDiameter: 10,
        primaryDepth: 5,
      };
    case "dense_reference":
      return {
        dominanceTie: 1.04,
        entropyFlat: 0.99,
        latticeResidual: 0.66 + depthSlack,
        railFragmentation: 0.86,
        typeInversions: 1,
        styleEntropy: 0.95,
        hickBits: 5.8,
        fittsIndex: 5.8,
        chromeToContent: 0.62,
        formFields: 12,
        graphDiameter: 10,
        primaryDepth: 5,
      };
  }
}

export function expectedRailBudget(archetype: PageArchetype): number {
  switch (archetype) {
    case "landing":
      return 3;
    case "form_flow":
      return 3;
    case "app_dashboard":
      return 6;
    case "article_docs":
      return 8;
    case "dense_reference":
      return 10;
  }
}
