package facade4sizeus

import (
	"context"
	"errors"
	"testing"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-go-core/facade"
)

// Verifies: sizeus#ac:record-and-lookup-current-size. Per-contact retrieval
// returns only that contact's records.
func TestGetContactSizes_ReturnsOnlyThatContactsRecords(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)

	emma := newCreateRequest("emma")
	createdEmma := mustCreateSizeRecord(t, ctx, emma)

	jack := newCreateRequest("jack")
	jack.Value = "38"
	mustCreateSizeRecord(t, ctx, jack)

	got, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: emma.SpaceRequest,
		ContactID:    "emma",
	})
	if err != nil {
		t.Fatalf("GetContactSizes() error: %v", err)
	}
	if len(got.Records) != 1 {
		t.Fatalf("GetContactSizes() returned %d records, want 1", len(got.Records))
	}
	if got.Records[0].ID != createdEmma.ID {
		t.Errorf("record ID = %q, want %q", got.Records[0].ID, createdEmma.ID)
	}
	if got.Records[0].Record.ContactID != "emma" {
		t.Errorf("contactID = %q, want emma", got.Records[0].Record.ContactID)
	}
}

func TestGetContactSizes_EmptyForUnknownContact(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	emma := newCreateRequest("emma")
	mustCreateSizeRecord(t, ctx, emma)

	got, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: emma.SpaceRequest,
		ContactID:    "nobody",
	})
	if err != nil {
		t.Fatalf("GetContactSizes() error: %v", err)
	}
	if len(got.Records) != 0 {
		t.Errorf("GetContactSizes() returned %d records, want 0", len(got.Records))
	}
}

func TestGetSpaceSizes_ReturnsAllRecordsOfTheSpace(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	emma := newCreateRequest("emma")
	mustCreateSizeRecord(t, ctx, emma)
	jack := newCreateRequest("jack")
	mustCreateSizeRecord(t, ctx, jack)

	got, err := GetSpaceSizes(userCtx(ctx, testUserID), GetSpaceSizesRequest{SpaceRequest: emma.SpaceRequest})
	if err != nil {
		t.Fatalf("GetSpaceSizes() error: %v", err)
	}
	if len(got.Records) != 2 {
		t.Fatalf("GetSpaceSizes() returned %d records, want 2", len(got.Records))
	}
	contacts := map[string]bool{}
	for _, item := range got.Records {
		contacts[item.Record.ContactID] = true
	}
	if !contacts["emma"] || !contacts["jack"] {
		t.Errorf("GetSpaceSizes() missing contacts, got %v", contacts)
	}
}

// Verifies: sizeus#ac:non-member-rejected. Non-members are rejected with an
// authorization error and get ZERO size data.
func TestGetContactSizes_NonMemberRejectedWithZeroData(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	emma := newCreateRequest("emma")
	mustCreateSizeRecord(t, ctx, emma)

	got, err := GetContactSizes(userCtx(ctx, nonMemberUserID), GetContactSizesRequest{
		SpaceRequest: emma.SpaceRequest,
		ContactID:    "emma",
	})
	if !errors.Is(err, facade.ErrUnauthorized) {
		t.Errorf("expected ErrUnauthorized, got: %v", err)
	}
	if len(got.Records) != 0 {
		t.Errorf("non-member received %d size records, want 0", len(got.Records))
	}
}

// Verifies: sizeus#ac:non-member-rejected (space-wide read path).
func TestGetSpaceSizes_NonMemberRejectedWithZeroData(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	emma := newCreateRequest("emma")
	mustCreateSizeRecord(t, ctx, emma)

	got, err := GetSpaceSizes(userCtx(ctx, nonMemberUserID), GetSpaceSizesRequest{SpaceRequest: emma.SpaceRequest})
	if !errors.Is(err, facade.ErrUnauthorized) {
		t.Errorf("expected ErrUnauthorized, got: %v", err)
	}
	if len(got.Records) != 0 {
		t.Errorf("non-member received %d size records, want 0", len(got.Records))
	}
}

func TestGetContactSizes_ValidatesRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	if _, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: newCreateRequest("emma").SpaceRequest,
	}); err == nil {
		t.Error("expected a validation error for missing contactID")
	}
}

func TestGetContactSizes_ValidatesSpaceRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	if _, err := GetContactSizes(userCtx(ctx, testUserID), GetContactSizesRequest{
		SpaceRequest: dto4spaceus.SpaceRequest{SpaceID: ""},
		ContactID:    "emma",
	}); err == nil {
		t.Error("expected a validation error for missing spaceID")
	}
}

func TestGetSpaceSizes_ValidatesSpaceRequest(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	if _, err := GetSpaceSizes(userCtx(ctx, testUserID), GetSpaceSizesRequest{
		SpaceRequest: dto4spaceus.SpaceRequest{SpaceID: ""},
	}); err == nil {
		t.Error("expected a validation error for missing spaceID")
	}
}

func TestQuerySizeRecords_DBProviderError(t *testing.T) {
	ctx, _ := newTestDBWithSpace(t, testSpaceID, testUserID)
	errCtx := facade.WithSneatDBProvider(ctx, func(context.Context) (dal.DB, error) {
		return nil, errors.New("simulated db provider error")
	})
	if _, err := querySizeRecords(userCtx(errCtx, testUserID), dto4spaceus.SpaceRequest{SpaceID: testSpaceID}, ""); err == nil {
		t.Error("expected db provider error, got nil")
	}
}

type mockQueryErrorDB struct {
	dal.DB
}

func (m mockQueryErrorDB) ExecuteQueryToRecordsReader(ctx context.Context, query dal.Query) (dal.RecordsReader, error) {
	return nil, errors.New("simulated query error")
}

func TestQuerySizeRecords_ExecuteQueryError(t *testing.T) {
	ctx, memDB := newTestDBWithSpace(t, testSpaceID, testUserID)
	wrappedDB := mockQueryErrorDB{DB: memDB}
	wrappedCtx := facade.WithSneatDB(ctx, wrappedDB)

	if _, err := GetSpaceSizes(userCtx(wrappedCtx, testUserID), GetSpaceSizesRequest{SpaceRequest: dto4spaceus.SpaceRequest{SpaceID: testSpaceID}}); err == nil {
		t.Error("expected query error, got nil")
	}
}
