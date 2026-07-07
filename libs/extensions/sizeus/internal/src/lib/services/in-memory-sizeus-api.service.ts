import { Injectable } from '@angular/core';
import {
  ICreateSizeRecordRequest,
  ISizeRecordItem,
  ISizeusApiService,
} from '@sneat/extension-sizeus-contract';
import { currentSizeRecord, ISizeRecord } from '@sneat/extension-sizeus-contract';
import { Observable, of, throwError } from 'rxjs';

// In-memory implementation of ISizeusApiService.
//
// The real backend (backend/facade4sizeus: CreateSizeRecord, GetContactSizes,
// GetContactSizeHistory, GetContactCurrentSizes, GetSpaceSizes) exists but is
// not deployed yet, so the standalone app and its e2e suite run fully against
// this implementation. It mirrors the backend semantics:
//   - records are stored per space (the backend keeps them under
//     /spaces/{spaceID}/ext/sizeus/...), keyed to the contact ID;
//   - createSizeRecord stamps the creation timestamp (server-assigned in the
//     real API) and generates a record ID;
//   - "current" uses the shared currentSizeRecord() rule from
//     @sneat/extension-sizeus-contract.
//
// A later task swaps this for the HTTP/Firestore-backed service by re-binding
// SIZEUS_API_SERVICE in provideSizeusInternal() — no consumer changes needed.
@Injectable()
export class InMemorySizeusApiService implements ISizeusApiService {
  // spaceID => append-only list of size record items.
  private readonly recordsBySpace = new Map<string, ISizeRecordItem[]>();

  private seq = 0;

  public createSizeRecord(
    request: ICreateSizeRecordRequest,
  ): Observable<ISizeRecordItem> {
    const missing = (
      ['spaceID', 'contactID', 'sizeTypeID', 'value', 'system'] as const
    ).find((field) => !request[field]?.trim());
    if (missing) {
      return throwError(() => new Error(`missing required field: ${missing}`));
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(request.effectiveDate)) {
      return throwError(
        () =>
          new Error(
            `effectiveDate must be an ISO date (YYYY-MM-DD), got: ${request.effectiveDate}`,
          ),
      );
    }
    const record: ISizeRecord = {
      contactID: request.contactID,
      sizeTypeID: request.sizeTypeID,
      value: request.value,
      system: request.system,
      effectiveDate: request.effectiveDate,
      // Stamped here in lieu of the server-assigned creation timestamp.
      createdAt: new Date().toISOString(),
      ...(request.note ? { note: request.note } : {}),
      ...(request.preferredBrandNote
        ? { preferredBrandNote: request.preferredBrandNote }
        : {}),
    };
    const item: ISizeRecordItem = { id: `szr-${++this.seq}`, record };
    const spaceRecords = this.recordsBySpace.get(request.spaceID) || [];
    this.recordsBySpace.set(request.spaceID, [...spaceRecords, item]);
    return of(item);
  }

  public getContactSizes(
    spaceID: string,
    contactID: string,
  ): Observable<readonly ISizeRecordItem[]> {
    return of(this.contactItems(spaceID, contactID));
  }

  public getContactSizeHistory(
    spaceID: string,
    contactID: string,
    sizeTypeID: string,
  ): Observable<readonly ISizeRecordItem[]> {
    return of(
      this.contactItems(spaceID, contactID).filter(
        (item) => item.record.sizeTypeID === sizeTypeID,
      ),
    );
  }

  public getContactCurrentSizes(
    spaceID: string,
    contactID: string,
  ): Observable<readonly ISizeRecordItem[]> {
    const items = this.contactItems(spaceID, contactID);
    const todayISO = new Date().toISOString().substring(0, 10);
    const currentItems: ISizeRecordItem[] = [];
    const sizeTypeIDs = [
      ...new Set(items.map((item) => item.record.sizeTypeID)),
    ];
    for (const sizeTypeID of sizeTypeIDs) {
      const ofType = items.filter(
        (item) => item.record.sizeTypeID === sizeTypeID,
      );
      const current = currentSizeRecord(
        ofType.map((item) => item.record),
        todayISO,
      );
      const currentItem = ofType.find((item) => item.record === current);
      if (currentItem) {
        currentItems.push(currentItem);
      }
    }
    return of(currentItems);
  }

  public getSpaceSizes(
    spaceID: string,
  ): Observable<readonly ISizeRecordItem[]> {
    return of([...(this.recordsBySpace.get(spaceID) || [])]);
  }

  private contactItems(spaceID: string, contactID: string): ISizeRecordItem[] {
    return (this.recordsBySpace.get(spaceID) || []).filter(
      (item) => item.record.contactID === contactID,
    );
  }
}
