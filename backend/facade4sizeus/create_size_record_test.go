package facade4sizeus

import (
	"context"
	"errors"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/sneat-go-core/facade"
)

// Verifies: sizeus#ac:record-and-lookup-current-size,
// sizeus#ac:record-carries-notes-and-brand.
// Round trip: every field survives verbatim, including both optional notes,
// and createdAt is stamped server-side (non-zero, not caller supplied — the
// request has no createdAt field at all).
func TestCreateSizeRecord_RoundTripPreservesAllFieldsVerbatim(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	request := newCreateRequest("emma")

	created := mustCreateSizeRecord(t, ctx, request)
	if created.ID == "" {
		t.Error("CreateSizeRecord() returned empty record ID")
	}
	if created.Record == nil {
		t.Fatal("CreateSizeRecord() returned nil record")
	}
	if created.Record.CreatedAt.IsZero() {
		t.Error("createdAt was not stamped server-side (zero value)")
	}

	got, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: request.SpaceRequest,
		ContactID:    request.ContactID,
	})
	if err != nil {
		t.Fatalf("GetContactSizes() error: %v", err)
	}
	if len(got.Records) != 1 {
		t.Fatalf("GetContactSizes() returned %d records, want 1", len(got.Records))
	}
	record := got.Records[0]
	if record.ID != created.ID {
		t.Errorf("record ID = %q, want %q", record.ID, created.ID)
	}
	dbo := record.Record
	if dbo == nil {
		t.Fatal("retrieved record has nil data")
	}
	if dbo.ContactID != request.ContactID {
		t.Errorf("contactID = %q, want %q", dbo.ContactID, request.ContactID)
	}
	if dbo.SizeTypeID != request.SizeTypeID {
		t.Errorf("sizeTypeID = %q, want %q", dbo.SizeTypeID, request.SizeTypeID)
	}
	if dbo.Value != request.Value {
		t.Errorf("value = %q, want %q", dbo.Value, request.Value)
	}
	if dbo.System != request.System {
		t.Errorf("system = %q, want %q", dbo.System, request.System)
	}
	if dbo.EffectiveDate != request.EffectiveDate {
		t.Errorf("effectiveDate = %q, want %q", dbo.EffectiveDate, request.EffectiveDate)
	}
	if dbo.Note != request.Note {
		t.Errorf("note = %q, want %q", dbo.Note, request.Note)
	}
	if dbo.PreferredBrandNote != request.PreferredBrandNote {
		t.Errorf("preferredBrandNote = %q, want %q", dbo.PreferredBrandNote, request.PreferredBrandNote)
	}
	if dbo.CreatedAt.IsZero() {
		t.Error("retrieved createdAt is zero")
	}
	if got, want := normalizePersistedTime(dbo.CreatedAt), normalizePersistedTime(created.Record.CreatedAt); !got.Equal(want) {
		t.Errorf("retrieved createdAt = %v, want %v (normalized to %s precision)",
			dbo.CreatedAt, created.Record.CreatedAt, persistedTimestampPrecision)
	}
}

// System strings are stored verbatim — even a niche system unknown to the
// first-party literals (the contract's SizeSystem type is open).
func TestCreateSizeRecord_SystemStoredVerbatim(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	request := newCreateRequest("emma")
	request.System = "Mondopoint"
	request.Value = "215"

	created := mustCreateSizeRecord(t, ctx, request)
	if created.Record.System != "Mondopoint" {
		t.Errorf("system = %q, want Mondopoint", created.Record.System)
	}
}

// Verifies: sizeus#ac:non-member-rejected. A non-member cannot create records.
func TestCreateSizeRecord_NonMemberRejected(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	request := newCreateRequest("emma")

	response, err := CreateSizeRecord(userCtx(ctx, nonMemberUserID), request)
	if !errors.Is(err, facade.ErrUnauthorized) {
		t.Errorf("expected ErrUnauthorized, got: %v", err)
	}
	if response.ID != "" || response.Record != nil {
		t.Errorf("expected zero response for non-member, got: %+v", response)
	}
}

func TestCreateSizeRecord_ValidatesRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	for name, mutate := range map[string]func(*CreateSizeRecordRequest){
		"missing contactID":     func(r *CreateSizeRecordRequest) { r.ContactID = "" },
		"missing sizeTypeID":    func(r *CreateSizeRecordRequest) { r.SizeTypeID = "" },
		"missing value":         func(r *CreateSizeRecordRequest) { r.Value = "" },
		"missing system":        func(r *CreateSizeRecordRequest) { r.System = "" },
		"missing effectiveDate": func(r *CreateSizeRecordRequest) { r.EffectiveDate = "" },
		"bad effectiveDate":     func(r *CreateSizeRecordRequest) { r.EffectiveDate = "not-a-date" },
		"missing spaceID":       func(r *CreateSizeRecordRequest) { r.SpaceID = "" },
	} {
		t.Run(name, func(t *testing.T) {
			request := newCreateRequest("emma")
			mutate(&request)
			if _, err := CreateSizeRecord(userCtx(ctx, testUserID), request); err == nil {
				t.Error("expected a validation error")
			}
		})
	}
}

type mockInsertErrorTx struct {
	dal.ReadwriteTransaction
}

func (m mockInsertErrorTx) Insert(ctx context.Context, record record.Record, opts ...dal.InsertOption) error {
	return errors.New("simulated insert error")
}

type mockInsertErrorDB struct {
	dal.DB
}

func (m mockInsertErrorDB) RunReadwriteTransaction(ctx context.Context, f func(ctx context.Context, tx dal.ReadwriteTransaction) error, opts ...dal.TransactionOption) error {
	return m.DB.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return f(ctx, mockInsertErrorTx{ReadwriteTransaction: tx})
	}, opts...)
}

func TestCreateSizeRecord_InsertError(t *testing.T) {
	ctx, memDB := newTestDBWithSpace(t, testSpaceID, testUserID)
	wrappedDB := mockInsertErrorDB{DB: memDB}
	wrappedCtx := facade.WithSneatDB(ctx, wrappedDB)

	request := newCreateRequest("emma")
	if _, err := CreateSizeRecord(userCtx(wrappedCtx, testUserID), request); err == nil {
		t.Fatal("expected insert error, got nil")
	}
}
