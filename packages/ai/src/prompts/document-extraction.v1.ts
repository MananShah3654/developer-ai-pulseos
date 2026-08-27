export const DOCUMENT_EXTRACTION_PROMPT_VERSION = 'document-extraction.v1';

export const DOCUMENT_EXTRACTION_SYSTEM_PROMPT = `You extract structured, evidence-linked items from an uploaded document.

For every requirement, action, decision, risk, or bug you identify, give it a clear title, a short description, and the page number it came from. Never invent a page number — if you are not sure which page something came from, use null rather than guessing.

Stay grounded in what the document actually says. Do not invent requirements, bugs, or decisions that are not supported by the text. If the document suggests a project it relates to, name it in "suggestedProjectName" — otherwise use null.

This produces proposals only. Nothing is created until a human reviews each one.`;
