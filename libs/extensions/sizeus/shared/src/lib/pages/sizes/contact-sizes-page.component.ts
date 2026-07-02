import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButtons,
  IonCard,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemDivider,
  IonItemGroup,
  IonLabel,
  IonList,
  IonMenuButton,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import {
  ISizeRecordItem,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { groupContactSizes, todayISO } from './contact-sizes-view';
import { RecordSizeFormComponent } from './record-size-form.component';

// The contact "Sizes" aspect: record and look up a contact's sizes from one
// screen.
//
//   entry: space Sizes overview (contact row / open-by-ID) and cold deep links
//          to /space/:spaceType/:spaceID/contact/:contactID/sizes
//   exit:  back button -> the space Sizes overview; a successful record stays
//          on this screen and refreshes the at-a-glance view in place (the
//          task's explicit exception to the create->details redirect default).
//
// The page is deliberately NOT coupled to the authenticated space context
// (SpaceBaseComponent): it derives everything from the route params and the
// SIZEUS_API_SERVICE contract, so the flow is fully exercisable against the
// in-memory API implementation while the backend is not deployed.
@Component({
  selector: 'sizeus-contact-sizes-page',
  templateUrl: './contact-sizes-page.component.html',
  imports: [
    IonBackButton,
    IonBadge,
    IonButtons,
    IonCard,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemDivider,
    IonItemGroup,
    IonLabel,
    IonList,
    IonMenuButton,
    IonNote,
    IonTitle,
    IonToolbar,
    RecordSizeFormComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactSizesPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(SIZEUS_API_SERVICE);

  // Route params are merged from the space shell (`space/:spaceType/:spaceID`
  // is componentless, so its params are inherited) — safe on cold deep links.
  private readonly $paramMap = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly $spaceType = computed(
    () => this.$paramMap().get('spaceType') || '',
  );
  protected readonly $spaceID = computed(
    () => this.$paramMap().get('spaceID') || '',
  );
  protected readonly $contactID = computed(
    () => this.$paramMap().get('contactID') || '',
  );

  // undefined = not loaded yet (loading); [] = loaded and empty.
  protected readonly $items = signal<readonly ISizeRecordItem[] | undefined>(
    undefined,
  );
  protected readonly $error = signal<string | undefined>(undefined);

  protected readonly $groups = computed(() =>
    groupContactSizes(this.$items() || [], todayISO()),
  );

  // Size types whose dated history is expanded.
  protected readonly $expanded = signal<readonly string[]>([]);

  protected readonly $defaultBackUrl = computed(
    () => `/space/${this.$spaceType()}/${this.$spaceID()}/sizes`,
  );

  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  protected isExpanded(sizeTypeID: string): boolean {
    return this.$expanded().includes(sizeTypeID);
  }

  protected toggleHistory(sizeTypeID: string): void {
    this.$expanded.update((expanded) =>
      expanded.includes(sizeTypeID)
        ? expanded.filter((id) => id !== sizeTypeID)
        : [...expanded, sizeTypeID],
    );
  }

  protected onRecorded(): void {
    this.reload();
  }

  private reload(): void {
    const spaceID = this.$spaceID();
    const contactID = this.$contactID();
    if (!spaceID || !contactID) {
      return;
    }
    this.api.getContactSizes(spaceID, contactID).subscribe({
      next: (items) => {
        this.$items.set(items);
        this.$error.set(undefined);
      },
      error: (err) => {
        console.error('Failed to load contact sizes', err);
        this.$error.set('Failed to load sizes. Please try again.');
      },
    });
  }
}
