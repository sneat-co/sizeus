// Package dbo4sizeus defines the persisted sizeus records and their dalgo keys.
// Size records live at /spaces/{spaceID}/ext/sizeus/sizes/{recordID} and carry
// a contactID field so all records for one contact are retrievable in a single
// query (see SizeRecordsCollectionRef / the facade4sizeus.GetContactSizes read).
package dbo4sizeus

import (
	"strings"
	"time"

	"github.com/sneat-co/sneat-go-core/validate"
	"github.com/strongo/validation"
)

// ExtensionID is the sizeus space-module ID. Size records are persisted under
// /spaces/{spaceID}/ext/sizeus/...
const ExtensionID = "sizeus"

// SizeRecordsCollection is the Firestore collection name for size records under
// the sizeus space module: /spaces/{spaceID}/ext/sizeus/sizes/{recordID}.
const SizeRecordsCollection = "sizes"

// SizeRecordDbo is a single size record for one contactus contact within a
// Space. Mirrors the ISizeRecord DTO of the sizeus contract: the value is
// stored verbatim in whichever size system the caller declares (EU/UK/US/JP/
// Mondopoint/cm/in/alpha/… — never normalized or converted), effectiveDate is
// an ISO date (YYYY-MM-DD) and createdAt is a server-assigned timestamp used to
// deterministically break same-effective-date ties.
type SizeRecordDbo struct {
	ContactID  string `json:"contactID" firestore:"contactID"`
	SizeTypeID string `json:"sizeTypeID" firestore:"sizeTypeID"`

	// Value is stored verbatim in the declared System — never normalized.
	Value  string `json:"value" firestore:"value"`
	System string `json:"system" firestore:"system"`

	// EffectiveDate is an ISO date string (YYYY-MM-DD).
	EffectiveDate string `json:"effectiveDate" firestore:"effectiveDate"`

	// CreatedAt is stamped server-side at creation (facade4sizeus.CreateSizeRecord).
	CreatedAt time.Time `json:"createdAt" firestore:"createdAt"`

	Note               string `json:"note,omitempty" firestore:"note,omitempty"`
	PreferredBrandNote string `json:"preferredBrandNote,omitempty" firestore:"preferredBrandNote,omitempty"`
}

// Validate returns an error if the persisted record is missing a required field
// or its effectiveDate is not a valid ISO date. Note and PreferredBrandNote are
// optional.
func (v *SizeRecordDbo) Validate() error {
	if strings.TrimSpace(v.ContactID) == "" {
		return validation.NewErrRecordIsMissingRequiredField("contactID")
	}
	if strings.TrimSpace(v.SizeTypeID) == "" {
		return validation.NewErrRecordIsMissingRequiredField("sizeTypeID")
	}
	if strings.TrimSpace(v.Value) == "" {
		return validation.NewErrRecordIsMissingRequiredField("value")
	}
	if strings.TrimSpace(v.System) == "" {
		return validation.NewErrRecordIsMissingRequiredField("system")
	}
	if v.EffectiveDate == "" {
		return validation.NewErrRecordIsMissingRequiredField("effectiveDate")
	}
	if _, err := validate.DateString(v.EffectiveDate); err != nil {
		return validation.NewErrBadRecordFieldValue("effectiveDate", err.Error())
	}
	if v.CreatedAt.IsZero() {
		return validation.NewErrRecordIsMissingRequiredField("createdAt")
	}
	return nil
}
