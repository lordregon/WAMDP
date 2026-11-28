import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GoeyToastService } from 'goey-toast-angular';
import { ConfirmationModalComponent } from '../../users/components/confirmation-modal/confirmation-modal.component';
import { SCHOOL_STATUS_DEACTIVATED, SchoolEntity } from '../models/school.model';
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

  readonly schoolId = signal<string | null>(null);
  readonly school = signal<SchoolEntity | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly loadError = signal<string>('');
  readonly submitError = signal<string>('');

  /** Confirmation modal for the platform-only status change. */
  readonly modalAction = signal<'deactivate' | 'reactivate' | null>(null);
  readonly modalLoading = signal<boolean>(false);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(191)]],
    allowedDomains: ['', [validateDomainList]],
    settingsJson: ['', [validateJsonObject]]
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
        this.form.patchValue({
          name: school.name,
          allowedDomains: (school.domains ?? []).join(', '),
          settingsJson: school.settings ? JSON.stringify(school.settings, null, 2) : ''
        });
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

  fieldError(controlName: 'name' | 'allowedDomains' | 'settingsJson'): string {
    const control = this.form.controls[controlName];
    if (!control.invalid || (!control.touched && !control.dirty)) {
      return '';
    }
    if (control.hasError('required')) {
      return 'The school name is required.';
    }
    if (control.hasError('maxlength')) {
      return 'The name cannot be longer than 191 characters.';
    }
    if (control.hasError('invalidDomains')) {
      return `These domains are not valid: ${(control.getError('invalidDomains') as string[]).join(', ')}.`;
    }
    if (control.hasError('invalidJson')) {
      return 'The settings must be a valid JSON object, for example { "maxUsers": 500 }.';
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

    const payload = {
      name: this.form.controls.name.value.trim(),
      allowedDomains: this.domainList().join(','),
      ...(this.parseSettings() !== undefined ? { settings: this.parseSettings() } : {})
    };

    const id = this.schoolId();
    const request$ = id
      ? this.schoolService.updateSchool(id, payload)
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

  /** `settingsJson` parsed back into an object; `undefined` when the field is empty or still invalid. */
  private parseSettings(): Record<string, unknown> | undefined {
    const raw = this.form.controls.settingsJson.value;
    if (!raw || !raw.trim()) return undefined;
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : undefined;
    } catch {
      return undefined;
    }
  }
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

/** The settings field is optional, but when used it must be a JSON object (the API refuses an array). */
function validateJsonObject(control: AbstractControl): ValidationErrors | null {
  const raw = String(control.value ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? null : { invalidJson: true };
  } catch {
    return { invalidJson: true };
  }
}

