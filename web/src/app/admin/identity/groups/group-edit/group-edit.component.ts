import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GoeyToastService } from 'goey-toast-angular';
import { SchoolSummaryOption } from '../../users/models/user.model';
import { UserManagementService } from '../../users/services/user-management.service';
import { PortalSessionService } from '../../services/portal-session.service';
import { GROUP_TYPE_OPTIONS, GroupEntity } from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';

/**
 * Create and edit a group (#54).
 *
 * `/admin/groups/new` posts (`groups:create`), `/admin/groups/:id/edit` patches (`groups:update`). A
 * platform admin picks the school; a school admin is fixed to their own school, which is what the API
 * allows them. The name is unique inside the school, so a duplicate comes back as a 409 and is shown as-is.
 */
@Component({
  selector: 'app-group-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './group-edit.component.html',
  styleUrls: ['./group-edit.component.scss']
})
export class GroupEditComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly groupService = inject(GroupManagementService);
  private readonly userService = inject(UserManagementService);
  private readonly toast = inject(GoeyToastService);
  readonly session = inject(PortalSessionService);

  readonly typeOptions = GROUP_TYPE_OPTIONS;

  readonly groupId = signal<string | null>(null);
  readonly group = signal<GroupEntity | null>(null);
  readonly schools = signal<SchoolSummaryOption[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly loadError = signal<string>('');
  readonly submitError = signal<string>('');

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(191)]],
    type: ['class', [Validators.required]],
    schoolId: ['']
  });

  readonly isEditMode = computed<boolean>(() => this.groupId() !== null);

  /** Only a platform admin chooses the school; a school admin creates groups in their own school. */
  readonly canPickSchool = computed<boolean>(() => this.session.isPlatformAdmin());

  /** The school a school admin is pinned to, shown instead of the select. */
  readonly fixedSchoolName = computed<string>(() => this.session.activeSchoolName() ?? '');

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      // Create mode: a platform admin needs the school list; a school admin already has their school.
      if (this.canPickSchool()) {
        this.userService.getSchools().subscribe({
          next: (schools) => {
            this.schools.set(schools);
            if (schools.length > 0 && !this.form.controls.schoolId.value) {
              this.form.controls.schoolId.setValue(schools[0].id);
            }
          },
          error: () => {}
        });
      } else {
        const schoolId = this.session.activeSchoolId();
        if (schoolId) this.form.controls.schoolId.setValue(schoolId);
      }
      return;
    }

    this.groupId.set(id);
    this.loadGroup(id);
  }

  loadGroup(id: string): void {
    this.isLoading.set(true);
    this.loadError.set('');

    this.groupService.getGroup(id).subscribe({
      next: (group) => {
        this.group.set(group);
        this.form.patchValue({ name: group.name, type: group.type, schoolId: group.schoolId });
        this.form.markAsPristine();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(this.groupService.extractErrorMessage(error, 'Failed to load this group.'));
        this.isLoading.set(false);
      }
    });
  }

  fieldError(controlName: 'name' | 'schoolId'): string {
    const control = this.form.controls[controlName];
    if (!control.invalid || (!control.touched && !control.dirty)) return '';
    if (control.hasError('required')) {
      return controlName === 'schoolId' ? 'Choose the school of the group.' : 'The group name is required.';
    }
    if (control.hasError('maxlength')) return 'The name cannot be longer than 191 characters.';
    return 'This value is not valid.';
  }

  submit(): void {
    if (this.isSaving()) return;
    this.form.markAllAsTouched();

    if (this.form.invalid) {
      this.submitError.set('Some fields are invalid. Check the messages below.');
      return;
    }

    const { name, type, schoolId } = this.form.getRawValue();
    this.isSaving.set(true);
    this.submitError.set('');

    const id = this.groupId();
    const request$ = id
      ? this.groupService.updateGroup(id, { name: name.trim(), type })
      : this.groupService.createGroup({ schoolId, name: name.trim(), type });

    request$.subscribe({
      next: (group) => {
        this.isSaving.set(false);
        this.toast.success(id ? 'Group saved' : 'Group created', { description: group.name });
        // Back to the list (which reloads) or to the roster of the group just created.
        void this.router.navigate(id ? ['/admin/groups'] : ['/admin/groups', group.id, 'members']);
      },
      error: (error) => {
        this.isSaving.set(false);
        const message = this.groupService.extractErrorMessage(error, 'The group could not be saved.');
        this.submitError.set(message);
        this.toast.error('Save failed', { description: message });
      }
    });
  }

  cancel(): void {
    void this.router.navigate(['/admin/groups']);
  }
}
