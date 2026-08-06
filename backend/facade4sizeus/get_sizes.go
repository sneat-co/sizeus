package facade4sizeus

import (
	"fmt"
	"reflect"
	"strings"

	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/record"
	"github.com/sneat-co/sizeus/backend/dbo4sizeus"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-core-modules/spaceus/facade4spaceus"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/validation"
)

// SizeRecordItem is a retrieved size record with its ID.
type SizeRecordItem struct {
	ID     string                    `json:"id"`
	Record *dbo4sizeus.SizeRecordDbo `json:"record"`
}

// GetSizesResponse carries the retrieved size records.
type GetSizesResponse struct {
	Records []SizeRecordItem `json:"records,omitempty"`
}

// GetContactSizesRequest requests all size records of one contact of a Space.
type GetContactSizesRequest struct {
	dto4spaceus.SpaceRequest
	ContactID string `json:"contactID"`
}

// Validate validates the request.
func (v GetContactSizesRequest) Validate() error {
	if err := v.SpaceRequest.Validate(); err != nil {
		return err
	}
	if strings.TrimSpace(v.ContactID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("contactID")
	}
	return nil
}

// GetSpaceSizesRequest requests all size records of a Space.
type GetSpaceSizesRequest struct {
	dto4spaceus.SpaceRequest
}

// GetContactSizes returns all size records of one contact, read in a single
// query from /spaces/{spaceID}/ext/sizeus/sizes filtered by the contactID
// field. Membership of the Space is enforced following the
// facade4spaceus.GetSpace pattern: non-members are rejected with
// facade.ErrUnauthorized and receive zero size data.
func GetContactSizes(ctx facade.ContextWithUser, request GetContactSizesRequest) (response GetSizesResponse, err error) {
	if err = request.Validate(); err != nil {
		return
	}
	if _, err = facade4spaceus.GetSpace(ctx, request.SpaceID); err != nil {
		return GetSizesResponse{}, err
	}
	return querySizeRecords(ctx, request.SpaceRequest, request.ContactID)
}

// GetSpaceSizes returns all size records of a Space (all contacts). Membership
// of the Space is enforced following the facade4spaceus.GetSpace pattern:
// non-members are rejected with facade.ErrUnauthorized and receive zero size
// data.
func GetSpaceSizes(ctx facade.ContextWithUser, request GetSpaceSizesRequest) (response GetSizesResponse, err error) {
	if err = request.Validate(); err != nil {
		return
	}
	if _, err = facade4spaceus.GetSpace(ctx, request.SpaceID); err != nil {
		return GetSizesResponse{}, err
	}
	return querySizeRecords(ctx, request.SpaceRequest, "")
}

// querySizeRecords reads size records of a Space in a single query; when
// contactID is not empty the query is filtered to that contact's records.
// Callers MUST have verified membership of the Space before calling this.
func querySizeRecords(ctx facade.ContextWithUser, request dto4spaceus.SpaceRequest, contactID string) (response GetSizesResponse, err error) {
	db, err := facade.GetSneatDB(ctx)
	if err != nil {
		return response, fmt.Errorf("failed to get db: %w", err)
	}
	var qb dal.IQueryBuilder = dal.From(dbo4sizeus.SizeRecordsCollectionRef(request.SpaceID)).NewQuery()
	if contactID != "" {
		qb = qb.WhereField("contactID", dal.Equal, contactID)
	}
	q := qb.SelectIntoRecord(func() record.Record {
		return record.NewRecordWithIncompleteKey(dbo4sizeus.SizeRecordsCollection, reflect.String, new(dbo4sizeus.SizeRecordDbo))
	})
	records, err := dal.ExecuteQueryAndReadAllToRecords(ctx, q, db)
	if err != nil {
		return response, fmt.Errorf("failed to query size records: %w", err)
	}
	response.Records = make([]SizeRecordItem, 0, len(records))
	for _, rec := range records {
		id, _ := rec.Key().ID.(string)
		response.Records = append(response.Records, SizeRecordItem{ID: id, Record: rec.Data().(*dbo4sizeus.SizeRecordDbo)})
	}
	return response, nil
}
