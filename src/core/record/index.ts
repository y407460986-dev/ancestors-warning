// Family record: the family graph plus the certificates it was built from. Adds relatives (with placeholder
// parents), names kinship, recognises conditions from the glossary, and turns a confirmed certificate into people,
// links and conditions. Pure TypeScript: no React, DOM, storage, crypto or network, and no AI.
// Spec: .kiro/specs/family-record/

export type {
  SourceId,
  CertificateSource,
  FamilyRecord,
  Relation,
  AddRelativeRequest,
  KinshipKey,
  Kinship,
  ConditionDraft,
  NewCondition,
  CertificatePeople,
  CauseField,
  CertificateProposal,
  PersonChoice,
  CertificatePlan,
} from './types';

export { createRecord, exportRecord, importRecord } from './serialize';
export { PLACEHOLDER_NAMES, attachParent, addRelative } from './relatives';
export { kinshipOf } from './kinship';
export { draftConditions, conditionFromDraft } from './conditions';
export { parseSex, certificatePeople, proposeFromCertificate } from './certificate-people';
export { applyCertificate } from './apply';

export const MODULE_NAME = 'core/record';
