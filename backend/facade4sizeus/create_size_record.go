// Package facade4sizeus is the membership-scoped facade over the sizeus
// records: every entry point verifies the acting user is a member of the
// target Space (following the facade4spaceus.GetSpace pattern) — non-members
// are rejected with facade.ErrUnauthorized and receive zero size data.
package facade4sizeus

import (
	"fmt"
	"strings"

	"github.com/dal-go/dalgo/dal"
	"github.com/sneat-co/sizeus/backend/dbo4sizeus"
	"github.com/sneat-co/sneat-core-modules/spaceus/dal4spaceus"
	"github.com/sneat-co/sneat-core-modules/spaceus/dto4spaceus"
	"github.com/sneat-co/sneat-go-core/facade"
	"github.com/sneat-co/sneat-go-core/validate"
	"github.com/strongo/random"
	"github.com/strongo/validation"
)

// sizeRecordIDLength is the length of a generated size record ID.
const sizeRecordIDLength = 9

// newSizeRecordID generates a random size record ID.
func newSizeRecordID() string {
	return random.ID(sizeRecordIDLength)
}

// CreateSizeRecordRequest is the request to record a size for a contact of a
// Space. It intentionally has NO createdAt field: the creation timestamp is
// stamped server-side by CreateSizeRecord.
type CreateSizeRecordRequest struct {
	dto4spaceus.SpaceRequest
	ContactID  string `json:"contactID"`
	SizeTypeID string `json:"sizeTypeID"`

	// Value is stored verbatim in the declared System — never normalized.
	Value  string `json:"value"`
	System string `json:"system"`

	// EffectiveDate is an ISO date string (YYYY-MM-DD).
	EffectiveDate string `json:"effectiveDate"`

	Note               string `json:"note,omitempty"`
	PreferredBrandNote string `json:"preferredBrandNote,omitempty"`
}

// Validate validates the request. Note and PreferredBrandNote are optional.
func (v CreateSizeRecordRequest) Validate() error {
	if err := v.SpaceRequest.Validate(); err != nil {
		return err
	}
	if strings.TrimSpace(v.ContactID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("contactID")
	}
	if strings.TrimSpace(v.SizeTypeID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("sizeTypeID")
	}
	if strings.TrimSpace(v.Value) == "" {
		return validation.NewErrRequestIsMissingRequiredField("value")
	}
	if strings.TrimSpace(v.System) == "" {
		return validation.NewErrRequestIsMissingRequiredField("system")
	}
	if v.EffectiveDate == "" {
		return validation.NewErrRequestIsMissingRequiredField("effectiveDate")
	}
	if _, err := validate.DateString(v.EffectiveDate); err != nil {
		return validation.NewErrBadRequestFieldValue("effectiveDate", err.Error())
	}
	return nil
}

// CreateSizeRecordResponse returns the ID and the persisted record.
type CreateSizeRecordResponse struct {
	ID     string                    `json:"id"`
	Record *dbo4sizeus.SizeRecordDbo `json:"record"`
}

// CreateSizeRecord persists a size record for a contact of a Space at
// /spaces/{spaceID}/ext/sizeus/sizes/{recordID}, stamping the server-assigned
// creation timestamp. Membership of the Space is enforced by the module space
// worker (non-members are rejected with facade.ErrUnauthorized before any
// write).
func CreateSizeRecord(ctx facade.ContextWithUser, request CreateSizeRecordRequest) (response CreateSizeRecordResponse, err error) {
	if err = request.Validate(); err != nil {
		return
	}
	recordID := newSizeRecordID()
	err = dal4spaceus.RunModuleSpaceWorkerWithUserCtx(ctx, request.SpaceID, dbo4sizeus.ExtensionID, new(dbo4sizeus.SizeusSpaceDbo),
		func(ctx facade.ContextWithUser, tx dal.ReadwriteTransaction, params *dal4spaceus.ModuleSpaceWorkerParams[*dbo4sizeus.SizeusSpaceDbo]) (err error) {
			entry := dbo4sizeus.NewSizeRecordEntry(request.SpaceID, recordID)
			*entry.Data = dbo4sizeus.SizeRecordDbo{
				ContactID:          request.ContactID,
				SizeTypeID:         request.SizeTypeID,
				Value:              request.Value,
				System:             request.System,
				EffectiveDate:      request.EffectiveDate,
				CreatedAt:          params.Started, // server-assigned creation timestamp
				Note:               request.Note,
				PreferredBrandNote: request.PreferredBrandNote,
			}
			if err = entry.Data.Validate(); err != nil {
				return fmt.Errorf("formed size record is not valid: %w", err)
			}
			if err = tx.Insert(ctx, entry.Record); err != nil {
				return fmt.Errorf("failed to insert size record: %w", err)
			}
			response.ID = recordID
			response.Record = entry.Data
			return nil
		})
	if err != nil {
		return CreateSizeRecordResponse{}, err
	}
	return
}
