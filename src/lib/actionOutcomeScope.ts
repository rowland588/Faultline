const prefix = 'method:action-outcome:';
export const outcomeScope = (actionId: string) => prefix + actionId;
export const isOutcomeNote = (testId?: string) => !!testId && testId.startsWith(prefix);
