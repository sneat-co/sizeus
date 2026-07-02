package dbo4sizeus

import (
	"github.com/strongo/strongoapp/with"
)

// SizeusSpaceDbo is the sizeus module entry for a Space, persisted at
// /spaces/{spaceID}/ext/sizeus. It currently carries no denormalized data —
// size records live in the module's "sizes" sub-collection — but the entry is
// required by the membership-gated module space worker (dal4spaceus).
type SizeusSpaceDbo struct {
	with.CreatedFields
}

// Validate returns an error if the module entry is not valid.
func (v *SizeusSpaceDbo) Validate() error {
	return nil
}
