/** Limits shared by the upload page, the results page and the API. */
export const MAX_RESUMES = 500;
/** The host rejects requests over 4.5 MB, so larger files are stopped before they are sent. */
export const MAX_FILE_MB = 4;
/** Resumes scored per request. Each request has 60 seconds, so this must stay small. */
export const SCORE_GROUP_SIZE = 10;
/** A longer checklist makes the AI's answers less careful, and slower. */
export const MAX_REQUIREMENTS = 20;
export const MAX_REQUIREMENT_CHARS = 200;
/** Batches are deleted this many days after upload. The privacy policy and homepage state it too. */
export const RETENTION_DAYS = 30;
