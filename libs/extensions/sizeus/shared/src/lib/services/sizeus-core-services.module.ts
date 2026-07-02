import { NgModule } from '@angular/core';
import {
  ISizeusAppStateService,
  SizeusAppStateService,
} from './sizeus-app-state.service';

// Provides the template UI-state service. The concrete ListService is no longer
// provided here — it is bound to the SIZEUS_SERVICE contract token by
// provideSizeusInternal() at app bootstrap (the app is the composition root).
@NgModule({
  providers: [
    {
      provide: ISizeusAppStateService,
      useClass: SizeusAppStateService,
    },
  ],
})
export class SizeusCoreServicesModule {}
