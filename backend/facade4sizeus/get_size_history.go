package facade4sizeus

import (
	"sort"
	"strings"
	"time"

	"github.com/sneat-co/sizeus/backend/dbo4sizeus"
	"github.com/sneat-co/sneat-core-modules/spaceus/facade4spaceus"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/strongo/validation"
)

// timeNow supplies the wall clock for the current-value reduction ("today");
// a package variable so tests can pin it to a fixed instant.
var timeNow = time.Now

// GetContactSizeHistoryRequest requests the full append-first history of one
// (contact, size type) pair.
type GetContactSizeHistoryRequest struct {
	GetContactSizesRequest
	SizeTypeID string `json:"sizeTypeID"`
}

// Validate validates the request.
func (v GetContactSizeHistoryRequest) Validate() error {
	if err := v.GetContactSizesRequest.Validate(); err != nil {
		return err
	}
	if strings.TrimSpace(v.SizeTypeID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("sizeTypeID")
	}
	return nil
}

// GetContactSizeHistory returns ALL size records of one (contact, size type)
// pair in chronological order: effectiveDate ascending, same-date ties by the
// server-assigned createdAt ascending. History is append-first — records are
// returned exactly as stored, never modified by later appends. Membership of
// the Space is enforced following the facade4spaceus.GetSpace pattern:
// non-members are rejected with facade.ErrUnauthorized and receive zero size
// data.
func GetContactSizeHistory(ctx facade.ContextWithUser, request GetContactSizeHistoryRequest) (response GetSizesResponse, err error) {
	if err = request.Validate(); err != nil {
		return
	}
	if _, err = facade4spaceus.GetSpace(ctx, request.SpaceID); err != nil {
		return GetSizesResponse{}, err
	}
	all, err := querySizeRecords(ctx, request.SpaceRequest, request.ContactID)
	if err != nil {
		return GetSizesResponse{}, err
	}
	response.Records = make([]SizeRecordItem, 0, len(all.Records))
	for _, item := range all.Records {
		if item.Record.SizeTypeID == request.SizeTypeID {
			response.Records = append(response.Records, item)
		}
	}
	sort.SliceStable(response.Records, func(i, j int) bool {
		return dbo4sizeus.ChronologicalLess(response.Records[i].Record, response.Records[j].Record)
	})
	return response, nil
}

// GetContactCurrentSizes returns the CURRENT size record per size type for one
// contact, applying the dbo4sizeus.CurrentSizeRecord reduction to each
// (contact, size type) group: the record with the latest non-future effective
// date wins, same-date ties are broken by the latest server-assigned
// createdAt, and future-dated records are dormant until their date arrives
// ("today" is taken from the server wall clock, UTC). Size types whose records
// are all future-dated are omitted. Membership of the Space is enforced
// following the facade4spaceus.GetSpace pattern: non-members are rejected with
// facade.ErrUnauthorized and receive zero size data.
func GetContactCurrentSizes(ctx facade.ContextWithUser, request GetContactSizesRequest) (response GetSizesResponse, err error) {
	if err = request.Validate(); err != nil {
		return
	}
	if _, err = facade4spaceus.GetSpace(ctx, request.SpaceID); err != nil {
		return GetSizesResponse{}, err
	}
	all, err := querySizeRecords(ctx, request.SpaceRequest, request.ContactID)
	if err != nil {
		return GetSizesResponse{}, err
	}
	todayISO := timeNow().UTC().Format("2006-01-02")

	itemsByRecord := make(map[*dbo4sizeus.SizeRecordDbo]SizeRecordItem, len(all.Records))
	recordsByType := make(map[string][]*dbo4sizeus.SizeRecordDbo)
	for _, item := range all.Records {
		itemsByRecord[item.Record] = item
		recordsByType[item.Record.SizeTypeID] = append(recordsByType[item.Record.SizeTypeID], item.Record)
	}
	response.Records = make([]SizeRecordItem, 0, len(recordsByType))
	for _, records := range recordsByType {
		if current := dbo4sizeus.CurrentSizeRecord(records, todayISO); current != nil {
			response.Records = append(response.Records, itemsByRecord[current])
		}
	}
	sort.Slice(response.Records, func(i, j int) bool { // deterministic output order
		return response.Records[i].Record.SizeTypeID < response.Records[j].Record.SizeTypeID
	})
	return response, nil
}
