package dbo4sizeus

import (
	"context"
	"testing"

	"github.com/dal-go/dalgo/access"
	"github.com/dal-go/record"
	"github.com/sneat-co/sneat-go-core/firestorepolicy"
)

func TestSizeRecordProductionPlacement(t *testing.T) {
	registry, _, err := firestorepolicy.DefaultRootRegistry()
	if err != nil {
		t.Fatal(err)
	}
	policy, err := registry.RootPolicy()
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name    string
		key     *record.Key
		allowed bool
	}{
		{"production factory", NewSizeRecordKey("space1", "size1"), true},
		{"global placement denied", record.NewKeyWithParentAndID(record.NewKeyWithID("ext", ExtensionID), SizeRecordsCollection, "size1"), false},
		{"user placement denied", record.NewKeyWithParentAndID(record.NewKeyWithParentAndID(record.NewKeyWithID("users", "user1"), "ext", ExtensionID), SizeRecordsCollection, "size1"), false},
		{"root placement denied", record.NewKeyWithID(SizeRecordsCollection, "size1"), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, op := range []access.Operations{access.Insert, access.Set, access.Update, access.Delete, access.Truncate} {
				d := policy.Decide(context.Background(), access.Request{Operation: op, Resources: []access.Resource{access.RecordResourceForKey(tc.key)}})
				if d.Allowed != (tc.allowed && op != access.Truncate) {
					t.Fatalf("%s %s allowed=%v: %s", op, tc.key, d.Allowed, d.Explanation)
				}
			}
		})
	}
}
