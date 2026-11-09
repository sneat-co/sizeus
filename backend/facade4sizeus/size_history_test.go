package facade4sizeus

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/sneat-co/sizeus/backend/dbo4sizeus"
	"github.com/sneat-co/sneat-go-core/facade"
)

// fixTodayAt pins the facade's "today" used by the current-value reduction to
// a fixed instant, restoring the wall clock when the test finishes.
func fixTodayAt(t *testing.T, today time.Time) {
	t.Helper()
	prev := timeNow
	timeNow = func() time.Time { return today }
	t.Cleanup(func() { timeNow = prev })
}

// fixedToday is the pinned "today" (2026-07-02) used by the history tests.
var fixedToday = time.Date(2026, 7, 2, 12, 0, 0, 0, time.UTC)

// createFootwearRecord records a footwear size for emma with the given value,
// system and effective date. It sleeps 1ms first so consecutive creates get
// strictly increasing server-assigned createdAt stamps (deterministic ties).
func createFootwearRecord(t *testing.T, ctx context.Context, value, system, effectiveDate string) CreateSizeRecordResponse {
	t.Helper()
	time.Sleep(time.Millisecond)
	request := newCreateRequest("emma")
	request.Value = value
	request.System = system
	request.EffectiveDate = effectiveDate
	request.Note = ""
	request.PreferredBrandNote = ""
	return mustCreateSizeRecord(t, ctx, request)
}

// mustMarshal returns the canonical JSON bytes of v.
func mustMarshal(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("json.Marshal() error: %v", err)
	}
	return b
}

func mustMarshalWithNormalizedCreatedAt(t *testing.T, v *dbo4sizeus.SizeRecordDbo) []byte {
	t.Helper()
	normalized := *v
	normalized.CreatedAt = normalizePersistedTime(normalized.CreatedAt)
	return mustMarshal(t, &normalized)
}

// Verifies: sizeus#ac:history-is-append-first. Emma has EU 31 (March) and
// EU 33 (September); recording EU 34 today makes 34 current while the history
// still shows 31 and 33 in chronological order, byte-identical to how they
// were stored before the third append.
func TestSizeHistory_AppendFirst_RecordingNewSizePreservesOldOnes(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)

	eu31 := createFootwearRecord(t, ctx, "31", "EU", "2025-03-15")
	eu33 := createFootwearRecord(t, ctx, "33", "EU", "2025-09-10")

	// Snapshot the prior records as stored before the new append.
	before := map[string][]byte{
		eu31.ID: mustMarshalWithNormalizedCreatedAt(t, eu31.Record),
		eu33.ID: mustMarshalWithNormalizedCreatedAt(t, eu33.Record),
	}

	eu34 := createFootwearRecord(t, ctx, "34", "EU", "2026-07-02")

	// The current footwear value becomes EU 34.
	current, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: newCreateRequest("emma").SpaceRequest,
		ContactID:    "emma",
	})
	if err != nil {
		t.Fatalf("GetContactCurrentSizes() error: %v", err)
	}
	if len(current.Records) != 1 {
		t.Fatalf("GetContactCurrentSizes() returned %d records, want 1 (one size type)", len(current.Records))
	}
	if got := current.Records[0]; got.ID != eu34.ID || got.Record.Value != "34" || got.Record.System != "EU" {
		t.Errorf("current footwear = %q %s %s, want EU 34 (id %s)", got.ID, got.Record.System, got.Record.Value, eu34.ID)
	}

	// The history still shows EU 31 (March) and EU 33 (September), in
	// chronological order, and the prior records are byte-identical.
	history, err := GetContactSizeHistory(userCtx(ctx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "emma",
		},
		SizeTypeID: "footwear",
	})
	if err != nil {
		t.Fatalf("GetContactSizeHistory() error: %v", err)
	}
	if len(history.Records) != 3 {
		t.Fatalf("GetContactSizeHistory() returned %d records, want 3", len(history.Records))
	}
	wantOrder := []string{eu31.ID, eu33.ID, eu34.ID}
	for i, item := range history.Records {
		if item.ID != wantOrder[i] {
			t.Errorf("history[%d].ID = %q, want %q (chronological order)", i, item.ID, wantOrder[i])
		}
		if wantBytes, isPrior := before[item.ID]; isPrior {
			if gotBytes := mustMarshalWithNormalizedCreatedAt(t, item.Record); string(gotBytes) != string(wantBytes) {
				t.Errorf("prior record %q was modified by a later append:\n got %s\nwant %s", item.ID, gotBytes, wantBytes)
			}
		}
	}
}

// Verifies: sizeus#ac:future-dated-record-not-yet-current. A footwear record
// effective one month from today does not change today's answer: current
// stays EU 33 until that date arrives.
func TestGetContactCurrentSizes_FutureDatedRecordNotYetCurrent(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)

	eu33 := createFootwearRecord(t, ctx, "33", "EU", "2026-06-01")
	createFootwearRecord(t, ctx, "34", "EU", "2026-08-02") // one month from today

	assertCurrentFootwear := func(wantID, wantValue string) {
		t.Helper()
		current, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "emma",
		})
		if err != nil {
			t.Fatalf("GetContactCurrentSizes() error: %v", err)
		}
		if len(current.Records) != 1 {
			t.Fatalf("GetContactCurrentSizes() returned %d records, want 1", len(current.Records))
		}
		if got := current.Records[0]; got.ID != wantID || got.Record.Value != wantValue {
			t.Errorf("current footwear = %q (id %s), want %q (id %s)", got.Record.Value, got.ID, wantValue, wantID)
		}
	}

	assertCurrentFootwear(eu33.ID, "33")
}

// Verifies: sizeus#ac:future-dated-record-not-yet-current (tie rule): when two
// footwear records share the same effective date the most recently created one
// is current.
func TestGetContactCurrentSizes_SameEffectiveDateLatestCreatedWins(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)

	first := createFootwearRecord(t, ctx, "33", "EU", "2026-05-01")
	second := createFootwearRecord(t, ctx, "34", "EU", "2026-05-01")
	if !second.Record.CreatedAt.After(first.Record.CreatedAt) {
		t.Fatalf("test precondition failed: createdAt stamps not strictly increasing (%v vs %v)",
			first.Record.CreatedAt, second.Record.CreatedAt)
	}

	current, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: newCreateRequest("emma").SpaceRequest,
		ContactID:    "emma",
	})
	if err != nil {
		t.Fatalf("GetContactCurrentSizes() error: %v", err)
	}
	if len(current.Records) != 1 {
		t.Fatalf("GetContactCurrentSizes() returned %d records, want 1", len(current.Records))
	}
	if got := current.Records[0]; got.ID != second.ID || got.Record.Value != "34" {
		t.Errorf("current footwear = %q (id %s), want the most recently created record %q (id %s)",
			got.Record.Value, got.ID, "34", second.ID)
	}
}

// Verifies: sizeus#ac:system-stored-verbatim. Shoe size "UK 1" round-trips as
// value "1" with system "UK" through create, history, and current-value
// retrieval — never silently normalized to another system.
func TestSizeRecord_UK1StaysUK1Verbatim(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)

	created := createFootwearRecord(t, ctx, "1", "UK", "2026-06-01")
	if created.Record.Value != "1" || created.Record.System != "UK" {
		t.Errorf("created record = %s %s, want UK 1 verbatim", created.Record.System, created.Record.Value)
	}

	spaceRequest := newCreateRequest("emma").SpaceRequest

	all, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{SpaceRequest: spaceRequest, ContactID: "emma"})
	if err != nil {
		t.Fatalf("GetContactSizes() error: %v", err)
	}
	if len(all.Records) != 1 || all.Records[0].Record.Value != "1" || all.Records[0].Record.System != "UK" {
		t.Errorf("GetContactSizes() = %+v, want one record UK 1 verbatim", all.Records)
	}

	current, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{SpaceRequest: spaceRequest, ContactID: "emma"})
	if err != nil {
		t.Fatalf("GetContactCurrentSizes() error: %v", err)
	}
	if len(current.Records) != 1 || current.Records[0].Record.Value != "1" || current.Records[0].Record.System != "UK" {
		t.Errorf("GetContactCurrentSizes() = %+v, want UK 1 verbatim", current.Records)
	}
}

// GetContactCurrentSizes reduces per size type: one current record per
// (contact, size type) pair.
func TestGetContactCurrentSizes_OneCurrentPerSizeType(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)

	createFootwearRecord(t, ctx, "31", "EU", "2025-03-15")
	footwear := createFootwearRecord(t, ctx, "33", "EU", "2025-09-10")

	time.Sleep(time.Millisecond)
	hat := newCreateRequest("emma")
	hat.SizeTypeID = "hat"
	hat.Value = "52"
	hat.System = "cm"
	hat.EffectiveDate = "2026-01-10"
	hatCreated := mustCreateSizeRecord(t, ctx, hat)

	current, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: hat.SpaceRequest,
		ContactID:    "emma",
	})
	if err != nil {
		t.Fatalf("GetContactCurrentSizes() error: %v", err)
	}
	if len(current.Records) != 2 {
		t.Fatalf("GetContactCurrentSizes() returned %d records, want 2 (footwear + hat)", len(current.Records))
	}
	byType := map[string]SizeRecordItem{}
	for _, item := range current.Records {
		byType[item.Record.SizeTypeID] = item
	}
	if got := byType["footwear"]; got.ID != footwear.ID {
		t.Errorf("current footwear ID = %q, want %q", got.ID, footwear.ID)
	}
	if got := byType["hat"]; got.ID != hatCreated.ID {
		t.Errorf("current hat ID = %q, want %q", got.ID, hatCreated.ID)
	}
}

// GetContactSizeHistory returns only the requested size type, oldest first.
func TestGetContactSizeHistory_FiltersBySizeTypeChronologically(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)

	// Insert out of chronological order to prove the facade sorts.
	september := createFootwearRecord(t, ctx, "33", "EU", "2025-09-10")
	march := createFootwearRecord(t, ctx, "31", "EU", "2025-03-15")

	time.Sleep(time.Millisecond)
	hat := newCreateRequest("emma")
	hat.SizeTypeID = "hat"
	hat.Value = "52"
	hat.System = "cm"
	hat.EffectiveDate = "2025-01-10"
	mustCreateSizeRecord(t, ctx, hat)

	history, err := GetContactSizeHistory(userCtx(ctx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: hat.SpaceRequest,
			ContactID:    "emma",
		},
		SizeTypeID: "footwear",
	})
	if err != nil {
		t.Fatalf("GetContactSizeHistory() error: %v", err)
	}
	if len(history.Records) != 2 {
		t.Fatalf("GetContactSizeHistory() returned %d records, want 2 (hat excluded)", len(history.Records))
	}
	if history.Records[0].ID != march.ID || history.Records[1].ID != september.ID {
		t.Errorf("history order = [%s %s], want [%s %s] (effectiveDate ascending)",
			history.Records[0].ID, history.Records[1].ID, march.ID, september.ID)
	}
}

// GetContactSizeHistory breaks same-effective-date ties by createdAt ascending.
func TestGetContactSizeHistory_SameDateTiesOrderedByCreatedAt(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)

	first := createFootwearRecord(t, ctx, "33", "EU", "2026-05-01")
	second := createFootwearRecord(t, ctx, "34", "EU", "2026-05-01")

	history, err := GetContactSizeHistory(userCtx(ctx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "emma",
		},
		SizeTypeID: "footwear",
	})
	if err != nil {
		t.Fatalf("GetContactSizeHistory() error: %v", err)
	}
	if len(history.Records) != 2 {
		t.Fatalf("GetContactSizeHistory() returned %d records, want 2", len(history.Records))
	}
	if history.Records[0].ID != first.ID || history.Records[1].ID != second.ID {
		t.Errorf("history order = [%s %s], want [%s %s] (createdAt ascending on same date)",
			history.Records[0].ID, history.Records[1].ID, first.ID, second.ID)
	}
}

// Verifies: sizeus#ac:non-member-rejected (history + current-value read paths).
func TestSizeHistoryReads_NonMemberRejectedWithZeroData(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	fixTodayAt(t, fixedToday)
	createFootwearRecord(t, ctx, "33", "EU", "2026-06-01")

	spaceRequest := newCreateRequest("emma").SpaceRequest

	history, err := GetContactSizeHistory(userCtx(ctx, nonMemberUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{SpaceRequest: spaceRequest, ContactID: "emma"},
		SizeTypeID:             "footwear",
	})
	if !errors.Is(err, facade.ErrUnauthorized) {
		t.Errorf("GetContactSizeHistory(): expected ErrUnauthorized, got: %v", err)
	}
	if len(history.Records) != 0 {
		t.Errorf("non-member received %d history records, want 0", len(history.Records))
	}

	current, err := GetContactCurrentSizes(userCtx(ctx, nonMemberUserID), GetContactSizesRequest{
		SpaceRequest: spaceRequest, ContactID: "emma",
	})
	if !errors.Is(err, facade.ErrUnauthorized) {
		t.Errorf("GetContactCurrentSizes(): expected ErrUnauthorized, got: %v", err)
	}
	if len(current.Records) != 0 {
		t.Errorf("non-member received %d current records, want 0", len(current.Records))
	}
}

func TestGetContactSizeHistory_ValidatesRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	if _, err := GetContactSizeHistory(userCtx(ctx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "emma",
		},
	}); err == nil {
		t.Error("expected a validation error for missing sizeTypeID")
	}

	if _, err := GetContactSizeHistory(userCtx(ctx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "",
		},
		SizeTypeID: "footwear",
	}); err == nil {
		t.Error("expected a validation error for missing contactID")
	}
}

func TestGetContactSizeHistory_QueryError(t *testing.T) {
	ctx, memDB := newTestDBWithSpace(t, testSpaceID, testUserID)
	wrappedDB := mockQueryErrorDB{DB: memDB}
	wrappedCtx := facade.WithSneatDB(ctx, wrappedDB)

	if _, err := GetContactSizeHistory(userCtx(wrappedCtx, testUserID), GetContactSizeHistoryRequest{
		GetContactSizesRequest: GetContactSizesRequest{
			SpaceRequest: newCreateRequest("emma").SpaceRequest,
			ContactID:    "emma",
		},
		SizeTypeID: "footwear",
	}); err == nil {
		t.Error("expected query error, got nil")
	}
}

func TestGetContactCurrentSizes_ValidatesRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	if _, err := GetContactCurrentSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: newCreateRequest("emma").SpaceRequest,
		ContactID:    "",
	}); err == nil {
		t.Error("expected a validation error for missing contactID")
	}
}

func TestGetContactCurrentSizes_QueryError(t *testing.T) {
	ctx, memDB := newTestDBWithSpace(t, testSpaceID, testUserID)
	wrappedDB := mockQueryErrorDB{DB: memDB}
	wrappedCtx := facade.WithSneatDB(ctx, wrappedDB)

	if _, err := GetContactCurrentSizes(userCtx(wrappedCtx, testUserID), GetContactSizesRequest{
		SpaceRequest: newCreateRequest("emma").SpaceRequest,
		ContactID:    "emma",
	}); err == nil {
		t.Error("expected query error, got nil")
	}
}
