import type { Category } from '@router/contracts'

// Test-only stand-in for the later asynchronous classifier. Keep this file
// out of the extension entrypoint to avoid shipping fixtures to shoppers.
export class FakeClassifier {
  constructor(
    private readonly lookup: ReadonlyMap<string, Category>,
    private readonly available = true,
  ) {}

  async classify(hostname: string): Promise<Category | 'unknown'> {
    if (!this.available) throw new Error('Classifier unavailable')
    return this.lookup.get(hostname.toLowerCase()) ?? 'unknown'
  }
}
