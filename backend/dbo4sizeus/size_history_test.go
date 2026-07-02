package dbo4sizeus

import (
	"testing"
	"time"
)

// sizeRecord builds a footwear size record for the reduction tests.
func sizeRecord(value, system, effectiveDate string, createdAt time.Time) *SizeRecordDbo {
	return &SizeRecordDbo{
		ContactID:     "emma",
		SizeTypeID:    "footwear",
		Value:         value,
		System:        system,
		EffectiveDate: effectiveDate,
		CreatedAt:     createdAt,
	}
}

// Verifies: sizeus#ac:history-is-append-first (reduction half: the latest
// non-future effective date wins — EU 31 (March) → EU 33 (September) →
// EU 34 (today) resolves to EU 34).
func TestCurrentSizeRecord_LatestNonFutureEffectiveDateWins(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	eu31 := sizeRecord("31", "EU", "2025-03-15", created)
	eu33 := sizeRecord("33", "EU", "2025-09-10", created.Add(time.Hour))
	eu34 := sizeRecord("34", "EU", "2026-07-02", created.Add(2*time.Hour))

	// Order of the input slice must not matter.
	for name, records := range map[string][]*SizeRecordDbo{
		"chronological": {eu31, eu33, eu34},
		"reversed":      {eu34, eu33, eu31},
		"shuffled":      {eu33, eu34, eu31},
	} {
		if got := CurrentSizeRecord(records, "2026-07-02"); got != eu34 {
			t.Errorf("%s: CurrentSizeRecord() = %+v, want EU 34", name, got)
		}
	}
}

// Verifies: sizeus#ac:future-dated-record-not-yet-current. A record effective
// one month from today is dormant: current stays EU 33 until the date arrives.
func TestCurrentSizeRecord_FutureDatedRecordIsDormant(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	eu33 := sizeRecord("33", "EU", "2026-06-01", created)
	eu34Future := sizeRecord("34", "EU", "2026-08-02", created.Add(time.Hour))
	records := []*SizeRecordDbo{eu33, eu34Future}

	if got := CurrentSizeRecord(records, "2026-07-02"); got != eu33 {
		t.Errorf("CurrentSizeRecord(today=2026-07-02) = %+v, want dormant future record skipped (EU 33)", got)
	}
	// Once the future date arrives, the record wakes up.
	if got := CurrentSizeRecord(records, "2026-08-02"); got != eu34Future {
		t.Errorf("CurrentSizeRecord(today=2026-08-02) = %+v, want EU 34", got)
	}
}

// Verifies: sizeus#ac:future-dated-record-not-yet-current (tie rule): when two
// records share the same effective date the most recently created one wins.
func TestCurrentSizeRecord_SameEffectiveDateTieBrokenByLatestCreatedAt(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	first := sizeRecord("33", "EU", "2026-05-01", created)
	second := sizeRecord("34", "EU", "2026-05-01", created.Add(time.Minute))

	for name, records := range map[string][]*SizeRecordDbo{
		"in creation order": {first, second},
		"reversed":          {second, first},
	} {
		if got := CurrentSizeRecord(records, "2026-07-02"); got != second {
			t.Errorf("%s: CurrentSizeRecord() = %+v, want the most recently created record", name, got)
		}
	}
}

// A record effective exactly today is current (only strictly future dates are
// dormant).
func TestCurrentSizeRecord_EffectiveTodayIsCurrent(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	today := sizeRecord("34", "EU", "2026-07-02", created)
	if got := CurrentSizeRecord([]*SizeRecordDbo{today}, "2026-07-02"); got != today {
		t.Errorf("CurrentSizeRecord() = %+v, want the record effective today", got)
	}
}

func TestCurrentSizeRecord_NoEffectiveRecordsYieldsNil(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	if got := CurrentSizeRecord(nil, "2026-07-02"); got != nil {
		t.Errorf("CurrentSizeRecord(nil) = %+v, want nil", got)
	}
	onlyFuture := []*SizeRecordDbo{sizeRecord("34", "EU", "2026-08-02", created)}
	if got := CurrentSizeRecord(onlyFuture, "2026-07-02"); got != nil {
		t.Errorf("CurrentSizeRecord(only future) = %+v, want nil", got)
	}
}

// ChronologicalLess orders by effectiveDate ascending, ties by createdAt
// ascending — the chronological order size history is retrieved in.
func TestChronologicalLess(t *testing.T) {
	created := time.Date(2026, 7, 2, 10, 0, 0, 0, time.UTC)
	march := sizeRecord("31", "EU", "2025-03-15", created.Add(time.Hour))
	september := sizeRecord("33", "EU", "2025-09-10", created)
	sameDateEarlier := sizeRecord("33", "EU", "2025-09-10", created.Add(-time.Hour))

	if !ChronologicalLess(march, september) {
		t.Error("ChronologicalLess(march, september) = false, want true")
	}
	if ChronologicalLess(september, march) {
		t.Error("ChronologicalLess(september, march) = true, want false")
	}
	if !ChronologicalLess(sameDateEarlier, september) {
		t.Error("ChronologicalLess(same date, earlier createdAt) = false, want true")
	}
	if ChronologicalLess(september, september) {
		t.Error("ChronologicalLess(x, x) = true, want false")
	}
}
