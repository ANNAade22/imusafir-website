(function () {
	'use strict';

	var DAY = 86400000;
	var CARD_STATES = ['past', 'live', 'next', 'upcoming', 'soon', 'month'];

	function startOfDay(date) {
		return new Date(date.getFullYear(), date.getMonth(), date.getDate());
	}

	function parseParts(value) {
		var parts = String(value || '').split('-').map(Number);
		if (!parts[0] || !parts[1]) return null;
		return {
			year: parts[0],
			month: parts[1] - 1,
			day: parts[2] || null,
		};
	}

	function daysBetween(from, to) {
		return Math.round((startOfDay(to) - startOfDay(from)) / DAY);
	}

	function rangeFor(card) {
		var startParts = parseParts(card.getAttribute('data-event-start'));
		if (!startParts) return null;

		var precision = card.getAttribute('data-event-precision') || (startParts.day ? 'day' : 'month');
		var endParts = parseParts(card.getAttribute('data-event-end')) || startParts;
		var start = new Date(startParts.year, startParts.month, startParts.day || 1);
		var end = precision === 'month' || !endParts.day
			? new Date(endParts.year, endParts.month + 1, 0)
			: new Date(endParts.year, endParts.month, endParts.day);

		return { start: start, end: end, precision: precision };
	}

	function countdown(days) {
		if (days <= 0) return 'Starts today';
		if (days === 1) return 'Starts tomorrow';
		return 'Starts in ' + days + ' days';
	}

	function endedCopy(daysAgo) {
		if (daysAgo <= 0) return 'Ended today';
		if (daysAgo === 1) return 'Ended yesterday';
		if (daysAgo <= 21) return 'Ended ' + daysAgo + ' days ago';
		return 'Already taken place';
	}

	function apply(card, kind, label, note) {
		CARD_STATES.forEach(function (state) {
			card.classList.remove('scroll-stack-card--' + state);
		});
		card.classList.add('scroll-stack-card--' + kind);

		var status = card.querySelector('[data-event-status]');
		if (status) {
			CARD_STATES.forEach(function (state) {
				status.classList.remove('scroll-stack-card__status--' + state);
			});
			status.classList.add('scroll-stack-card__status--' + kind);
			status.textContent = label;
		}

		var when = card.querySelector('[data-event-when]');
		if (when) when.textContent = note || '';
	}

	function classify(cards) {
		var today = startOfDay(new Date());
		var upcoming = [];

		cards.forEach(function (card) {
			var range = rangeFor(card);
			if (!range) return;

			if (today > range.end) {
				apply(card, 'past', 'Passed', endedCopy(daysBetween(range.end, today)));
				return;
			}

			if (range.precision === 'day' && today >= range.start && today <= range.end) {
				var dayIndex = daysBetween(range.start, today) + 1;
				var total = daysBetween(range.start, range.end) + 1;
				apply(card, 'live', 'Happening now', 'Day ' + dayIndex + ' of ' + total);
				return;
			}

			if (range.precision === 'month' && today >= range.start && today <= range.end) {
				apply(card, 'month', 'This month', 'Exact dates still to come');
				return;
			}

			if (range.precision === 'day' && today < range.start) {
				upcoming.push({ card: card, start: range.start });
				return;
			}

			apply(card, 'soon', 'Coming soon', '');
		});

		upcoming.sort(function (a, b) {
			return a.start - b.start;
		});

		upcoming.forEach(function (item, index) {
			var days = daysBetween(today, item.start);
			if (index === 0) {
				apply(item.card, 'next', 'Up next', countdown(days));
			} else {
				apply(item.card, 'upcoming', 'Upcoming', countdown(days));
			}
		});
	}

	function init() {
		var cards = Array.prototype.slice.call(document.querySelectorAll('.scroll-stack-card[data-event-start]'));
		if (!cards.length) return;
		classify(cards);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
