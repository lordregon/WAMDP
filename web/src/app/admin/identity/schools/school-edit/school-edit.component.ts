import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GoeyToastService } from 'goey-toast-angular';
import { ConfirmationModalComponent } from '../../users/components/confirmation-modal/confirmation-modal.component';
import {
  SCHOOL_FEATURE_OPTIONS,
  SCHOOL_SETTING_CONTACT_EMAIL,
  SCHOOL_SETTING_FEATURES,
  SCHOOL_SETTING_MAX_USERS,
  SCHOOL_STATUS_DEACTIVATED,
  SchoolEntity,
  SchoolFeatureKey
} from '../models/school.model';
import { PortalSessionService } from '../../services/portal-session.service';
import { SchoolManagementService } from '../services/school-management.service';

/** One allowed domain: lowercase label with at least one dot, no scheme, path or spaces. */
const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Create and edit a school (#54, Section 4.5).
 *
 * One form, two modes: `/admin/schools/new` posts, `/admin/schools/:id/edit` patches. The API decides who
 * may do it (`schools:create` for the platform admin, `schools:update` for a school admin on their own
 * school), and the page shows whatever the backend answers — a duplicate name or a domain another school
 * already owns comes back as a 409 and is shown as-is, next to the field it concerns.
 *
 * Domains are edited as one comma-separated line because that is the API contract (`allowedDomains`);
 * every entry is validated here first so an invalid domain is refused before the round trip.
 *
 * Settings are edited as typed controls — a checkbox per documented feature, a number and an email —
 * instead of a raw JSON box: the JSON placeholder could not show what is actually allowed. Any key the
 * form does not know is kept untouched, so editing a school never drops a setting it does not understand.
 */
@Component({
  selector: 'app-school-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, ConfirmationModalComponent],
  templateUrl: './school-edit.component.html',
  styleUrls: ['./school-edit.component.scss']
})
export class SchoolEditComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly schoolService = inject(SchoolManagementService);
  private readonly toast = inject(GoeyToastService);
  readonly session = inject(PortalSessionService);

  /** The documented capabilities, rendered as one checkbox each. */
  readonly featureOptions = SCHOOL_FEATURE_OPTIONS;
  readonly maxUsersKey = SCHOOL_SETTING_MAX_USERS;
  readonly contactEmailKey = SCHOOL_SETTING_CONTACT_EMAIL;

  readonly schoolId = signal<string | null>(null);
  readonly school = signal<SchoolEntity | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly loadError = signal<string>('');
  readonly submitError = signal<string>('');

  /** Settings keys the form does not edit (`theme`, an older custom key...), posted back unchanged. */
  readonly preservedSettings = signal<Record<string, unknown>>({});
  readonly preservedKeys = computed<string[]>(() => Object.keys(this.preservedSettings()).sort());

  /** Confirmation modal for the platform-only status change. */
  readonly modalAction = signal<'deactivate' | 'reactivate' | null>(null);
  readonly modalLoading = signal<boolean>(false);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(191)]],
    allowedDomains: ['', [validateDomainList]],
    maxUsers: ['', [Validators.min(1), Validators.max(1_000_000_000)]],
    contactEmail: ['', [Validators.email, Validators.maxLength(191)]],
    features: this.fb.nonNullable.group({
      rag: [false],
      offline: [false],
      images: [false]
    })
  });

  readonly isEditMode = computed<boolean>(() => this.schoolId() !== null);
  readonly isDeactivated = computed<boolean>(
    () => (this.school()?.status ?? '').toLowerCase() === SCHOOL_STATUS_DEACTIVATED
  );

  /** `schools:delete`: create, deactivate and reactivate stay platform-only in the API. */
  readonly canChangeStatus = computed<boolean>(
    () => this.session.hasPermission('schools:delete') && this.isEditMode()
  );

  /** `schools:create`: the "new school" form is a platform-admin screen. */
  readonly canCreate = computed<boolean>(() => this.session.hasPermission('schools:create'));

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      // Create mode: nothing to load.
      return;
    }
    this.schoolId.set(id);
    this.loadSchool(id);
  }

  loadSchool(id: string): void {
    this.isLoading.set(true);
    this.loadError.set('');

    this.schoolService.getSchoolById(id).subscribe({
      next: (school) => {
        this.school.set(school);
        const settings = (school.settings ?? {}) as Record<string, unknown>;
        this.form.patchValue({
          name: school.name,
          allowedDomains: (school.domains ?? []).join(', '),
          maxUsers: typeof settings[this.maxUsersKey] === 'number' ? String(settings[this.maxUsersKey]) : '',
          contactEmail: typeof settings[this.contactEmailKey] === 'string' ? String(settings[this.contactEmailKey]) : '',
          features: this.readFeatures(settings)
        });
        this.preservedSettings.set(this.unknownSettings(settings));
        this.form.markAsPristine();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(this.schoolService.extractErrorMessage(error, 'Failed to load this school.'));
        this.isLoading.set(false);
      }
    });
  }

  /** Trimmed name, and the domains the line actually holds (comma and space separated, deduplicated). */
  domainList(): string[] {
    const raw = this.form.controls.allowedDomains.value ?? '';
    return [...new Set(
      raw
        .split(/[,\s]+/)
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean)
    )];
  }

  fieldError(controlName: 'name' | 'allowedDomains' | 'maxUsers' | 'contactEmail'): string {
    const control = this.form.controls[controlName];
    if (!control.invalid || (!control.touched && !control.dirty)) {
      return '';
    }
    if (control.hasError('required')) {
      return 'The school name is required.';
    }
    if (control.hasError('maxlength')) {
      return controlName === 'contactEmail'
        ? 'The email cannot be longer than 191 characters.'
        : 'The name cannot be longer than 191 characters.';
    }
    if (control.hasError('invalidDomains')) {
      return `These domains are not valid: ${(control.getError('invalidDomains') as string[]).join(', ')}.`;
    }
    if (control.hasError('min')) {
      return 'The user limit must be at least 1.';
    }
    if (control.hasError('max')) {
      return 'That user limit is too large.';
    }
    if (control.hasError('email')) {
      return 'Enter a valid email address, for example admin@school.edu.';
    }
    return 'This value is not valid.';
  }

  submit(): void {
    if (this.isSaving()) return;
    this.form.markAllAsTouched();

    if (this.form.invalid) {
      this.submitError.set('Some fields are invalid. Check the messages below.');
      return;
    }

    this.isSaving.set(true);
    this.submitError.set('');

    const settings = this.buildSettings();
    const payload = {
      name: this.form.controls.name.value.trim(),
      allowedDomains: this.domainList().join(','),
      settings
    };
    const id = this.schoolId();

    // On an edit, an untouched settings block is left out of the PATCH: the API keeps it as it is and the
    // audit trail does not report a settings change that did not happen.
    const body = id && this.settingsUnchanged(settings) ? { ...payload, settings: undefined } : payload;
    const request$ = id
      ? this.schoolService.updateSchool(id, body)
      : this.schoolService.createSchool(payload);

    request$.subscribe({
      next: (school) => {
        this.isSaving.set(false);
        this.toast.success(id ? 'School saved' : 'School created', {
          description: `${school.name} is ${school.status}.`
        });
        // Back to the list, which reloads from the API, so the change is visible immediately.
        void this.router.navigate(['/admin/schools']);
      },
      error: (error) => {
        this.isSaving.set(false);
        const message = this.schoolService.extractErrorMessage(error, 'The school could not be saved.');
        this.submitError.set(message);
        this.toast.error('Save failed', { description: message });
      }
    });
  }

  cancel(): void {
    void this.router.navigate(['/admin/schools']);
  }

  openStatusModal(action: 'deactivate' | 'reactivate'): void {
    this.modalAction.set(action);
  }

  closeModal(): void {
    if (this.modalLoading()) return;
    this.modalAction.set(null);
  }

  confirmStatusChange(): void {
    const school = this.school();
    const action = this.modalAction();
    if (!school || !action || this.modalLoading()) return;

    this.modalLoading.set(true);
    const request$ =
      action === 'deactivate'
        ? this.schoolService.deactivateSchool(school.id)
        : this.schoolService.reactivateSchool(school.id);

    request$.subscribe({
      next: (updated) => {
        this.school.set(updated);
        this.modalLoading.set(false);
        this.modalAction.set(null);
        this.toast.success(action === 'deactivate' ? 'School deactivated' : 'School reactivated', {
          description:
            action === 'deactivate'
              ? `${updated.name} can no longer sign in. Its data is kept.`
              : `${updated.name} can sign in again.`
        });
      },
      error: (error) => {
        this.modalLoading.set(false);
        this.modalAction.set(null);
        const message = this.schoolService.extractErrorMessage(error, 'The status could not be changed.');
        this.submitError.set(message);
        this.toast.error('Status change failed', { description: message });
      }
    });
  }

  /** The features stored on the school, as the checkbox group the form uses. */
  private readFeatures(settings: Record<string, unknown>): Record<SchoolFeatureKey, boolean> {
    const selected = Array.isArray(settings[SCHOOL_SETTING_FEATURES])
      ? (settings[SCHOOL_SETTING_FEATURES] as unknown[]).map((entry) => String(entry).toLowerCase())
      : [];
    return {
      rag: selected.includes('rag'),
      offline: selected.includes('offline'),
      images: selected.includes('images')
    };
  }

  /** Everything in `settings` that the form does not edit, kept as it is. */
  private unknownSettings(settings: Record<string, unknown>): Record<string, unknown> {
    const known = new Set<string>([SCHOOL_SETTING_MAX_USERS, SCHOOL_SETTING_CONTACT_EMAIL, SCHOOL_SETTING_FEATURES]);
    return Object.fromEntries(Object.entries(settings).filter(([key]) => !known.has(key)));
  }

  /**
   * `settings` rebuilt from the controls: the chosen features, the user limit and the contact email when
   * they are filled, plus every key the form does not understand (untouched). Empty answers are omitted
   * rather than stored as `null`, so a school with no settings keeps an empty object.
   */
  private buildSettings(): Record<string, unknown> {
    const features = Object.entries(this.form.controls.features.getRawValue())
      .filter(([, enabled]) => enabled)
      .map(([key]) => key);
    const maxUsers = Number(this.form.controls.maxUsers.value);
    const contactEmail = this.form.controls.contactEmail.value.trim();

    return {
      ...this.preservedSettings(),
      ...(this.form.controls.maxUsers.value.trim() !== '' && Number.isFinite(maxUsers) ? { maxUsers } : {}),
      ...(contactEmail ? { contactEmail } : {}),
      ...(features.length > 0 ? { features } : {})
    };
  }

  /**
   * True when the form's settings match what the school already has, so `PATCH` is not sent a `settings`
   * field at all and editing the name does not record a phantom settings change in the audit trail.
   */
  private settingsUnchanged(next: Record<string, unknown>): boolean {
    const current = (this.school()?.settings ?? {}) as Record<string, unknown>;
    return JSON.stringify(normaliseSettings(next)) === JSON.stringify(normaliseSettings(current));
  }
}

/** Drops `null`/`undefined`/empty-array entries so two semantically equal settings compare equal. */
function normaliseSettings(settings: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(settings)
      .map(([key, value]) => [key, Array.isArray(value) && value.length === 0 ? null : value] as const)
      .filter(([, value]) => value !== null && value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
  );
}

/** Rejects an `allowedDomains` line holding anything that is not `example.edu` shaped. */
function validateDomainList(control: AbstractControl): ValidationErrors | null {
  const raw = String(control.value ?? '');
  const entries = raw
    .split(/[,\s]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const invalid = entries.filter((entry) => !DOMAIN_PATTERN.test(entry));
  return invalid.length > 0 ? { invalidDomains: invalid } : null;
}

