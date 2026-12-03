export interface Metric { details: string; verdict: string }
export interface Analysis {
 condition: string; reviewPriority: 'Routine'|'Prompt'|'Urgent'|'Unassessable';
 title: string; bodySite: string; description: string; symptoms: string[];
 engine: string; analyzedAt: string; confidence: number|null;
 explanation: {primarySummary: string; colorVariation: string};
 abcde: {asymmetry: Metric; border: Metric; color: Metric & {palette: string[]}; diameter: Metric & {mm: number|null}; evolution: Metric};
 recommendations: string[]; limitations: string[]; region: number[]|null;
}
export interface ScanRecord {
 id: string; case_id: string; created_at: string; notes: string;
 images: {url: string; path: string; captured_at: string}[];
 report: {summary: string; notice: string; analysis?: Analysis};
}
export interface ClinicalContext {
 profile: {display_name?: string; user_id?: string};
 scans: ScanRecord[];
 cases: {id: string; title: string; body_area: string}[];
}
export interface AnalysisInput {imageBase64: string; title: string; bodySite: string; description: string; symptoms: string[]; presetType: string}
