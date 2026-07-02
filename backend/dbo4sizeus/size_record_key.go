package dbo4sizeus

import (
	"github.com/dal-go/dalgo/dal"
	"github.com/dal-go/dalgo/record"
	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
	"github.com/sneat-co/sneat-go-core/coretypes"
)

// SizeRecordEntry is a loaded size record with its key/ID.
type SizeRecordEntry = record.DataWithID[string, *SizeRecordDbo]

// NewSizeRecordKey builds the dalgo key for a size record:
// /spaces/{spaceID}/ext/sizeus/sizes/{recordID}.
func NewSizeRecordKey(spaceID coretypes.SpaceID, recordID string) *dal.Key {
	spaceModuleKey := dbo4spaceus.NewSpaceModuleKey(spaceID, ExtensionID)
	return dal.NewKeyWithParentAndID(spaceModuleKey, SizeRecordsCollection, recordID)
}

// NewSizeRecordEntry builds an empty SizeRecordEntry addressed by
// (spaceID, recordID).
func NewSizeRecordEntry(spaceID coretypes.SpaceID, recordID string) (entry SizeRecordEntry) {
	key := NewSizeRecordKey(spaceID, recordID)
	entry.ID = recordID
	entry.Key = key
	entry.Data = new(SizeRecordDbo)
	entry.Record = dal.NewRecordWithData(key, entry.Data)
	return
}

// SizeRecordsCollectionRef is the dalgo collection ref for a space's size
// records: /spaces/{spaceID}/ext/sizeus/sizes. All records of one contact are
// retrievable from it in a single query filtered by the contactID field.
func SizeRecordsCollectionRef(spaceID coretypes.SpaceID) dal.CollectionRef {
	spaceModuleKey := dbo4spaceus.NewSpaceModuleKey(spaceID, ExtensionID)
	return dal.NewCollectionRef(SizeRecordsCollection, "", spaceModuleKey)
}
