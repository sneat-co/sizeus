package dbo4sizeus

import (
	"fmt"
	"testing"
	"time"

	"github.com/sneat-co/sneat-core-modules/spaceus/dbo4spaceus"
)

func validSizeRecord() *SizeRecordDbo {
	return &SizeRecordDbo{
		ContactID:          "contact1",
		SizeTypeID:         "footwear",
		Value:              "33",
		System:             "EU",
		EffectiveDate:      "2026-07-02",
		CreatedAt:          time.Now(),
		Note:               "running shoes became too small",
		PreferredBrandNote: "Nike 34",
	}
}

func TestSizeRecordDbo_Validate_Valid(t *testing.T) {
	if err := validSizeRecord().Validate(); err != nil {
		t.Errorf("valid record failed validation: %v", err)
	}
}

func TestSizeRecordDbo_Validate_OptionalNotesMayBeEmpty(t *testing.T) {
	v := validSizeRecord()
	v.Note = ""
	v.PreferredBrandNote = ""
	if err := v.Validate(); err != nil {
		t.Errorf("record without notes failed validation: %v", err)
	}
}

func TestSizeRecordDbo_Validate_RequiredFields(t *testing.T) {
	for name, mutate := range map[string]func(*SizeRecordDbo){
		"contactID":     func(v *SizeRecordDbo) { v.ContactID = "" },
		"sizeTypeID":    func(v *SizeRecordDbo) { v.SizeTypeID = "" },
		"value":         func(v *SizeRecordDbo) { v.Value = "" },
		"system":        func(v *SizeRecordDbo) { v.System = "" },
		"effectiveDate": func(v *SizeRecordDbo) { v.EffectiveDate = "" },
		"createdAt":     func(v *SizeRecordDbo) { v.CreatedAt = time.Time{} },
	} {
		t.Run(name, func(t *testing.T) {
			v := validSizeRecord()
			mutate(v)
			if err := v.Validate(); err == nil {
				t.Errorf("expected validation error when %s is missing", name)
			}
		})
	}
}

func TestSizeRecordDbo_Validate_BadEffectiveDate(t *testing.T) {
	v := validSizeRecord()
	v.EffectiveDate = "02/07/2026"
	if err := v.Validate(); err == nil {
		t.Error("expected validation error for non ISO effectiveDate")
	}
}

// TestNewSizeRecordKey_Path verifies records are persisted under
// /spaces/{spaceID}/ext/sizeus/sizes/{recordID}.
func TestNewSizeRecordKey_Path(t *testing.T) {
	key := NewSizeRecordKey("space1", "rec1")
	if key.ID != "rec1" {
		t.Errorf("key.ID = %v, want rec1", key.ID)
	}
	if key.Collection() != SizeRecordsCollection {
		t.Errorf("key.Collection() = %v, want %v", key.Collection(), SizeRecordsCollection)
	}
	moduleKey := key.Parent()
	if moduleKey == nil {
		t.Fatal("size record key has no parent (expected the sizeus module key)")
	}
	if got := fmt.Sprintf("%v", moduleKey.ID); got != ExtensionID {
		t.Errorf("module key ID = %v, want %v", got, ExtensionID)
	}
	if moduleKey.Collection() != dbo4spaceus.SpaceModulesCollection {
		t.Errorf("module key collection = %v, want %v", moduleKey.Collection(), dbo4spaceus.SpaceModulesCollection)
	}
	spaceKey := moduleKey.Parent()
	if spaceKey == nil {
		t.Fatal("module key has no parent (expected the space key)")
	}
	if got := fmt.Sprintf("%v", spaceKey.ID); got != "space1" {
		t.Errorf("space key ID = %v, want space1", got)
	}
	if spaceKey.Collection() != dbo4spaceus.SpacesCollection {
		t.Errorf("space key collection = %v, want %v", spaceKey.Collection(), dbo4spaceus.SpacesCollection)
	}
}

func TestNewSizeRecordEntry(t *testing.T) {
	entry := NewSizeRecordEntry("space1", "rec1")
	if entry.ID != "rec1" {
		t.Errorf("entry.ID = %v, want rec1", entry.ID)
	}
	if entry.Data == nil {
		t.Error("entry.Data is nil")
	}
	if entry.Record == nil {
		t.Error("entry.Record is nil")
	}
}

func TestSizeusSpaceDbo_Validate(t *testing.T) {
	if err := new(SizeusSpaceDbo).Validate(); err != nil {
		t.Errorf("empty module entry failed validation: %v", err)
	}
}

func TestSizeRecordsCollectionRef(t *testing.T) {
	col := SizeRecordsCollectionRef("space1")
	if col.Name() != SizeRecordsCollection {
		t.Errorf("col.Name() = %v, want %v", col.Name(), SizeRecordsCollection)
	}
	if col.Parent() == nil {
		t.Error("col.Parent() is nil")
	}
}
