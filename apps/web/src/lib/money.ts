/** "CHF 149", "CHF 12.42": no decimals for whole amounts. */
export const money = (amount: number, currency = 'CHF') =>
	new Intl.NumberFormat('en-CH', {
		style: 'currency',
		currency,
		minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
		maximumFractionDigits: 2
	}).format(amount);
