import { mergeWorkflowConfig } from '../config/workflowMerge';

describe('the workflow language', () => {
  it('applies when the integrator set none, and yields to their own prop', () => {
    expect(mergeWorkflowConfig({ language: 'fr' }, {} as Record<string, unknown>)['language']).toBe('fr');
    expect(mergeWorkflowConfig({ language: 'fr' }, { language: 'ar' } as Record<string, unknown>)['language']).toBe('ar');
  });
});
