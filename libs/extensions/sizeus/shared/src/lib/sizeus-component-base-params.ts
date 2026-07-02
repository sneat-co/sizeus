import { Injectable, inject } from '@angular/core';
import {
  IListBrief,
  IListDbo,
  ISizeusService,
  SIZEUS_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { SpaceComponentBaseParams } from '@sneat/space-components';
import { ModuleSpaceItemService } from '@sneat/space-services';

// The template service obtained via the contract token. BaseListPage passes it to
// the SpaceItemPageBaseComponent super constructor, which expects a concrete
// ModuleSpaceItemService<IListBrief, IListDbo>; the bound implementation extends
// exactly that, so the injected value is typed as the intersection.
export type SizeusServiceWithSpaceItem = ISizeusService &
  ModuleSpaceItemService<IListBrief, IListDbo>;

@Injectable()
export class SizeusComponentBaseParams {
  readonly spaceParams = inject(SpaceComponentBaseParams);
  readonly listService = inject<SizeusServiceWithSpaceItem>(SIZEUS_SERVICE);
}
