package facade4sizeus

import (
	"context"
	"testing"
	"time"

	"github.com/sneat-co/sneat-go-core/sneatcoretesting"
	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/models/dbmodels"
)

// testUserID is the default acting user (a member of the seeded Space).
const testUserID = "user1"

// nonMemberUserID is a user that is NOT a member of the seeded Space.
const nonMemberUserID = "intruder"

// testSpaceID is the family Space used by the facade tests.
const testSpaceID coretypes.SpaceID = "space1"

// newTestDBWithSpace builds an in-memory dalgo DB seeded with a single family
// Space record (members = userIDs), wires facade.GetSneatDB to it, and returns
// the DB. Mirrors the assetus facade test harness.
func newTestDBWithSpace(t *testing.T, spaceID coretypes.SpaceID, userIDs ...string) dal.DB {
	t.Helper()
	db := sneatcoretesting.NewMemoryDB()
	now := time.Now()
	space := dbo4spaceus.NewSpaceEntry(spaceID)
	space.Data.Type = coretypes.SpaceTypeFamily
	space.Data.Title = "Test family space"
	space.Data.Status = dbmodels.StatusActive
	space.Data.CreatedAt = now
	space.Data.CreatedBy = "seed"
	space.Data.IncreaseVersion(now, "seed")
	space.Data.UserIDs = userIDs
	if err := space.Data.Validate(); err != nil {
		t.Fatalf("seed space invalid: %v", err)
	}
	ctx := context.Background()
	if err := db.RunReadwriteTransaction(ctx, func(ctx context.Context, tx dal.ReadwriteTransaction) error {
		return tx.Insert(ctx, space.Record)
	}); err != nil {
		t.Fatalf("failed to seed space: %v", err)
	}
	facade.GetSneatDB = func(context.Context) (dal.DB, error) { return db, nil }
	return db
}

// userCtx returns a ContextWithUser for the given user.
func userCtx(userID string) facade.ContextWithUser {
	return facade.NewContextWithUserID(context.Background(), userID)
}

// newCreateRequest builds a fully-populated CreateSizeRecordRequest for Emma.
func newCreateRequest(contactID string) CreateSizeRecordRequest {
	return CreateSizeRecordRequest{
		SpaceRequest:       dto4spaceus.SpaceRequest{SpaceID: testSpaceID},
		ContactID:          contactID,
		SizeTypeID:         "footwear",
		Value:              "33",
		System:             "EU",
		EffectiveDate:      "2026-07-02",
		Note:               "running shoes became too small",
		PreferredBrandNote: "Nike 34",
	}
}

// mustCreateSizeRecord creates a size record as testUserID or fails the test.
func mustCreateSizeRecord(t *testing.T, request CreateSizeRecordRequest) CreateSizeRecordResponse {
	t.Helper()
	response, err := CreateSizeRecord(userCtx(testUserID), request)
	if err != nil {
		t.Fatalf("CreateSizeRecord() error: %v", err)
	}
	return response
}
