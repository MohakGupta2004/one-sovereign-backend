export type StoredResult = {
  id: string;
  case_id: string;
  document_type: string;
  created_at: string;
  data: unknown;
  warnings: string[];
  needs_review: boolean;
  meta: unknown;
};

// In memory only: everything is lost when the server restarts.
export class ResultStore {
  private results: StoredResult[] = [];

  add(result: StoredResult) {
    this.results.push(result);
  }

  list(caseId?: string): StoredResult[] {
    if (!caseId) return [...this.results];
    return this.results.filter((result) => result.case_id === caseId);
  }
}
