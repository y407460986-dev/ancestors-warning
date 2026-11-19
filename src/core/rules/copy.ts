// Every user-facing sentence the rules produce, in one place so the wording can be reviewed against
// .kiro/steering/medical-safety.md. Rules for this file:
// - Questions for a doctor only: never "you have", "you will get", risk percentages, "diagnosis" (use "diagnosed"),
//   "guaranteed" or "safe" (see banned-phrases.ts). No treatment, medication or dosage advice.
// - Plain words; explain each medical term in brackets the first time it appears in a finding.
// - Only fixed words and numbers. Never insert names or record text, so user data cannot change the wording.
import type { FindingCertainty } from './types';

/** Ends every ask-doctor explanation (medical-safety.md: never show a worrying result without it). */
// "Many", not "most": for high-penetrance syndromes (e.g. Lynch) "most never get it" would be too strong.
export const REASSURANCE =
  'Many people with a family history of a disease never get it, and screening helps find problems early.';

function withReassurance(text: string): string {
  return `${text} ${REASSURANCE}`;
}

/** Ages are shown as whole numbers, or with one decimal when the record has one. */
export function formatAge(age: number): string {
  return Number.isInteger(age) ? String(age) : String(Math.round(age * 10) / 10);
}

const CLOSE_FAMILY = 'parents, brothers, sisters or children';
const COLORECTAL_TERMS =
  'Colorectal cancer (cancer of the large bowel) or an advanced adenoma (a large or worrying growth in the bowel ' +
  'lining that can turn into cancer)';
const GENETIC_COUNSELING = 'a health professional who explains inherited conditions and genetic tests';

export interface YoungestAge {
  age: number;
  /** Only the age at death is known, so the relative was diagnosed by (not at) this age. */
  atDeathOnly: boolean;
}

export const COPY = {
  r0: {
    question: 'At least one record in your family is an infection or an injury, which is not usually a family risk.',
    explanation:
      'Infections (illnesses caused by germs, such as tuberculosis, once called consumption) and injuries ' +
      '(such as accidents) are not usually passed down in families. On their own, they do not suggest that a ' +
      'disease runs in your family.',
  },
  r1: {
    earlyQuestion(youngest: YoungestAge | undefined): string {
      const base =
        'Ask your doctor whether you should have a colonoscopy (a camera check of the large bowel) every 5 years, ' +
        'starting at age 40 or 10 years before the age at which your youngest affected close relative was ' +
        'diagnosed, whichever is earlier.';
      if (youngest === undefined) return base;
      const how = youngest.atDeathOnly ? 'by' : 'at';
      let detail = ` In your family, the youngest was diagnosed ${how} age ${formatAge(youngest.age)}`;
      if (youngest.age >= 10) {
        detail += `, so the earlier start would be age ${formatAge(Math.min(40, youngest.age - 10))}`;
      }
      return `${base}${detail}.`;
    },
    earlyExplanation: withReassurance(
      `${COLORECTAL_TERMS} was found in two or more of your ${CLOSE_FAMILY}, or in one of them before age 60. ` +
        'Bowel screening guidelines suggest starting earlier and checking more often when this happens.',
    ),
    at40Question:
      'Ask your doctor whether you should start colorectal cancer screening (tests that look for bowel cancer ' +
      'early) at age 40, which is earlier than usual.',
    at40Explanation: withReassurance(
      `${COLORECTAL_TERMS} was found in one of your ${CLOSE_FAMILY}, at age 60 or older or at an age that is not ` +
        'recorded. Bowel screening guidelines suggest starting screening at age 40 in this case.',
    ),
  },
  r2: {
    question:
      `Ask your doctor whether you should talk to a genetic counselor (${GENETIC_COUNSELING}) about Lynch ` +
      'syndrome (an inherited condition linked to bowel, womb and some other cancers).',
    explanation(includesMe: boolean): string {
      const who = includesMe
        ? 'Three or more people in your blood family, including you,'
        : 'Three or more of your blood relatives';
      return withReassurance(
        `${who} had cancers linked to Lynch syndrome (such as cancer of the bowel, the womb lining or the small ` +
          'bowel), in at least two generations, and one of them was diagnosed before age 50. Doctors use this ' +
          'pattern, called the Amsterdam II criteria, to decide who may benefit from genetic counseling.',
      );
    },
  },
  r3: {
    question:
      'Ask your doctor whether you should be referred for genetic counseling (a meeting with ' +
      `${GENETIC_COUNSELING}) about BRCA (inherited changes in the BRCA1 or BRCA2 genes that are linked to ` +
      'breast and ovarian cancer).',
    explanation(score: number): string {
      return withReassurance(
        `Breast or ovarian cancer on one side of your family adds up to ${score} points on the Pedigree ` +
          'Assessment Tool, a short checklist that doctors use to decide who may benefit from genetic counseling. ' +
          'The tool suggests a referral at 8 points or more. Some things that add points, such as Ashkenazi ' +
          'Jewish heritage or cancer in both breasts, are not recorded here, so the real score could be higher.',
      );
    },
  },
  r4: {
    question:
      'Ask your doctor whether you should have your cholesterol checked, and whether familial ' +
      'hypercholesterolemia (an inherited cause of very high cholesterol) could run in your family.',
    explanation: withReassurance(
      `One of your ${CLOSE_FAMILY} had coronary heart disease (narrowed heart arteries, which can lead to a heart ` +
        'attack) at a young age: before 55 in a man or when sex is not recorded, or before 65 in a woman. Heart ' +
        'guidelines treat this as a reason to look more closely at cholesterol.',
    ),
  },
  r5: {
    question:
      'Ask your doctor whether your family should be checked for inherited heart conditions, such as heart rhythm ' +
      'problems.',
    explanation: withReassurance(
      'A close blood relative (such as a parent, brother, sister, grandparent, aunt or uncle) died suddenly from a ' +
        'heart cause before age 50. Some sudden deaths at a young age come from heart conditions that run in ' +
        'families and can be found with tests, so heart guidelines recommend checking close relatives.',
    ),
  },
  r6: {
    question: 'Ask your doctor whether you should be screened for diabetes (checked with a blood sugar test).',
    explanation: withReassurance(
      `One of your ${CLOSE_FAMILY} had diabetes (too much sugar in the blood). Diabetes guidelines list this as a ` +
        'reason to check blood sugar, even when there are no symptoms.',
    ),
  },
  certainty: {
    base: {
      high: 'The records behind this are marked as confirmed.',
      medium: 'At least one record behind this is marked as probable rather than confirmed, so certainty is medium.',
      low: 'At least one record behind this is marked as only possible, so certainty is low.',
    } satisfies Record<FindingCertainty, string>,
    oldRecordLowered(from: FindingCertainty, to: FindingCertainty): string {
      return (
        'At least one of these relatives died before 1950, when causes of death were often recorded imprecisely, ' +
        `so certainty is lowered from ${from} to ${to}.`
      );
    },
    oldRecordAlreadyLow:
      'At least one of these relatives also died before 1950, when causes of death were often recorded imprecisely.',
  },
} as const;
