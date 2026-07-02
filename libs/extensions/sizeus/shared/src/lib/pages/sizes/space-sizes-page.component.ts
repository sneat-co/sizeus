import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonMenuButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { SIZEUS_API_SERVICE } from '@sneat/extension-sizeus-contract';
import { summarizeSpaceSizesByContact } from './contact-sizes-view';

// Space-level Sizes overview — the entry screen of the Sizes aspect:
//
//   entry: the space side menu's "Sizes" item.
//   exit:  a contact row (or the open-by-ID affordance) -> that contact's
//          Sizes view (contact/:contactID/sizes); back -> the space's lists.
//
// It lists the contacts that have recorded sizes (mirrors the backend's
// GetSpaceSizes). Until the contactus members directory is wired into this
// standalone app, a contact with no records yet is reachable via the
// open-by-contact-ID affordance below.
@Component({
  selector: 'sizeus-space-sizes-page',
  templateUrl: './space-sizes-page.component.html',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonItemDivider,
    IonLabel,
    IonList,
    IonMenuButton,
    IonTitle,
    IonToolbar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpaceSizesPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SIZEUS_API_SERVICE);

  private readonly $paramMap = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly $spaceType = computed(
    () => this.$paramMap().get('spaceType') || '',
  );
  protected readonly $spaceID = computed(
    () => this.$paramMap().get('spaceID') || '',
  );

  protected readonly $contacts = signal<
    readonly { contactID: string; sizeTypeCount: number }[] | undefined
  >(undefined);
  protected readonly $error = signal<string | undefined>(undefined);

  protected readonly $defaultBackUrl = computed(
    () => `/space/${this.$spaceType()}/${this.$spaceID()}/lists`,
  );

  protected readonly contactID = new FormControl<string>('', {
    nonNullable: true,
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => {
      const spaceID = this.$spaceID();
      if (!spaceID) {
        return;
      }
      this.api.getSpaceSizes(spaceID).subscribe({
        next: (items) => {
          this.$contacts.set(summarizeSpaceSizesByContact(items));
          this.$error.set(undefined);
        },
        error: (err) => {
          console.error('Failed to load space sizes', err);
          this.$error.set('Failed to load sizes. Please try again.');
        },
      });
    });
  }

  protected contactSizesUrl(contactID: string): string {
    return `/space/${this.$spaceType()}/${this.$spaceID()}/contact/${contactID}/sizes`;
  }

  protected openContact(): void {
    const contactID = this.contactID.value.trim();
    if (!contactID) {
      return;
    }
    this.router
      .navigateByUrl(this.contactSizesUrl(contactID))
      .catch(console.error);
  }
}
