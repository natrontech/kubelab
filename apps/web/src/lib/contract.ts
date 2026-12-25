import { hourPack } from '#lib/plans.ts';
import { m } from '#lib/paraglide/messages.js';

/**
 * A withdrawable purchase's name in the learner's language. withdrawal.ts keeps the English
 * name in the event row, so a retried receipt can rebuild it.
 */
export function contractName(
	kind: 'pro' | 'pass' | 'week' | 'hours',
	english: string,
	locale: 'en' | 'de'
) {
	if (kind === 'hours') return m.contract_hours({ hours: hourPack.hours }, { locale });
	if (kind === 'pass') return m.contract_pass({}, { locale });
	if (kind === 'week') return m.contract_week({}, { locale });
	return english.endsWith('yearly')
		? m.contract_pro_year({}, { locale })
		: m.contract_pro_month({}, { locale });
}

/** A contract on the cancel page (cancel.ts), in the reader's language. */
export function planName(kind: 'pro' | 'team' | 'pass' | 'week' | 'hours', locale: 'en' | 'de') {
	if (kind === 'pro') return 'Pro';
	if (kind === 'team') return 'Team';
	return contractName(kind, '', locale);
}
