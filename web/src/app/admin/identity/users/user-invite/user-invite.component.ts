import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GoeyToastService } from 'goey-toast-angular';
import { AssignmentService } from '../../assignments/services/assignment.service';
import { GroupOption } from '../../assignments/models/assignment.model';
import { PortalSessionService } from '../../services/portal-session.service';
import { AssignableRoleOption, SchoolSummaryOption, UserEntity } from '../models/user.model';
import { UserManagementService } from '../services/user-management.service';

/**
 * Invite a user (#58, Section 4.5): how a new person joins the application.
 *
 * The form only offers what the signed-in administrator may actually use: a platform admin picks any
 * school, a school admin is pinned to their own; the roles come from `GET /assignments/assignable-roles`
 * (platform-scoped roles are not offered to a school admin) and the optional group from the groups of the
 * chosen school. The API is the authority on the email domain: an address outside the school's allowed
 * domains comes back as a 400 naming the domain, and that message is shown next to the field.
 */
@Component({
  selector: 'app-user-invite',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './user-invite.component.html',
  styleUrls: ['./user-invite.component.scss']
})
export class UserInviteComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserManagementService);
  private readonly assignmentService = inject(AssignmentService);
  private readonly toast = inject(GoeyToastService);
  readonly session = inject(PortalSessionService);

  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly submitError = signal<string>('');
  /** The domain refusal, shown on the email field rather than only as a summary (#58). */
  readonly emailError = signal<string>('');

  readonly schools = signal<SchoolSummaryOption[]>([]);
  readonly assignableRoles = signal<AssignableRoleOption[]>([]);
  readonly groups = signal<GroupOption[]>([]);
  readonly isGroupsLoading = signal<boolean>(false);

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    schoolId: ['', [Validators.required]],
    role: ['STUDENT', [Validators.required]],
    groupId: ['']
  });

  /** Only a platform admin chooses the school; a school admin invites into their own. */
  readonly canPickSchool = computed<boolean>(() => this.session.isPlatformAdmin());

  /** The school a school admin is pinned to, shown instead of the select. */
  readonly fixedSchoolName = computed<string>(() => this.session.activeSchoolName() ?? '');

  ngOnInit(): void {
    if (this.canPickSchool()) {
      this.userService.getSchools().subscribe({
        next: (schools) => {
          this.schools.set(schools);
          const first = schools[0]?.id ?? '';
          this.form.controls.schoolId.setValue(first);
          if (first) this.loadRolesAndGroups(first);
          this.isLoading.set(false);
        },
        error: (error) => {
          this.submitError.set(this.userService.extractErrorMessage(error, 'Failed to load the schools.'));
          this.isLoading.set(false);
        }
      });
      return;
    }

    const schoolId = this.session.activeSchoolId() ?? '';
    this.form.controls.schoolId.setValue(schoolId);
    if (schoolId) {
      this.loadRolesAndGroups(schoolId);
    } else {
      this.isLoading.set(false);
    }
  }

  onSchoolChange(schoolId: string): void {
    this.form.controls.schoolId.setValue(schoolId);
    // The group belongs to a school, so it is reset when the school moves.
    this.form.controls.groupId.setValue('');
    this.groups.set([]);
    if (schoolId) this.loadRolesAndGroups(schoolId);
  }

  /** Roles and groups both depend on the school: load them together, keep the first role selected. */
  loadRolesAndGroups(schoolId: string): void {
    this.isLoading.set(true);
    this.userService.getAssignableRoles(schoolId).subscribe({
      next: (roles) => {
        // A school admin never sees a platform-scoped role: the API refuses it, so do not offer it.
        const usable = this.session.isPlatformAdmin() ? roles : roles.filter((role) => role.scope !== 'platform');
        this.assignableRoles.set(usable);
        const current = this.form.controls.role.value;
        if (!usable.some((role) => role.name === current)) {
          this.form.controls.role.setValue(usable[0]?.name ?? 'STUDENT');
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.assignableRoles.set([]);
        this.isLoading.set(false);
      }
    });

    this.isGroupsLoading.set(true);
    this.assignmentService.getGroups(schoolId).subscribe({
      next: (groups) => {
        this.groups.set(groups);
        this.isGroupsLoading.set(false);
      },
      error: () => {
        this.groups.set([]);
        this.isGroupsLoading.set(false);
      }
    });
  }

  fieldError(controlName: 'fullName' | 'email'): string {
    const control = this.form.controls[controlName];
    if (controlName === 'email' && this.emailError()) return this.emailError();
    if (!control.invalid || (!control.touched && !control.dirty)) return '';
    if (control.hasError('required')) {
      return controlName === 'email' ? 'The email address is required.' : 'The full name is required.';
    }
    if (control.hasError('email')) return 'Enter a valid email address, for example jane@school.edu.';
    if (control.hasError('maxlength')) {
      return controlName === 'email'
        ? 'The email cannot be longer than 254 characters.'
        : 'The name cannot be longer than 100 characters.';
    }
    return 'This value is not valid.';
  }

  /** Trims (and lowercases) the email when the field loses focus, so a pasted address with spaces is accepted. */
  normaliseEmail(): void {
    const control = this.form.controls.email;
    const trimmed = control.value.trim().toLowerCase();
    if (trimmed !== control.value) {
      control.setValue(trimmed);
    }
  }

  submit(): void {
    if (this.isSaving()) return;
    this.form.markAllAsTouched();
    this.emailError.set('');
    this.submitError.set('');

    if (this.form.invalid) {
      this.submitError.set('Some fields are invalid. Check the messages below.');
      return;
    }

    const { fullName, email, schoolId, role, groupId } = this.form.getRawValue();
    this.isSaving.set(true);

    this.userService
      .inviteUser({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        schoolId: schoolId || undefined,
        role: role || undefined,
        ...(groupId ? { groupId } : {})
      })
      .subscribe({
        next: (user: UserEntity) => {
          this.isSaving.set(false);
          this.toast.success('Invitation sent', {
            description: `${user.fullName} was invited as ${this.roleLabel(role)}. They join with their ${this.schoolLabel(schoolId)} email.`
          });
          // Back to the list, which reloads: the new user is there with the `invited` status.
          void this.router.navigate(['/admin/users']);
        },
        error: (error) => {
          this.isSaving.set(false);
          const message = this.userService.extractErrorMessage(error, 'The invitation could not be sent.');
          // A domain refusal belongs to the email field; anything else is a summary above the form.
          if (message.toLowerCase().includes('domain')) {
            this.emailError.set(message);
          } else {
            this.submitError.set(message);
          }
          this.toast.error('Invitation failed', { description: message });
        }
      });
  }

  roleLabel(role: string): string {
    return this.assignableRoles().find((option) => option.name === role)?.name ?? role;
  }

  schoolLabel(schoolId: string): string {
    return this.schools().find((school) => school.id === schoolId)?.name ?? this.fixedSchoolName() ?? 'school';
  }

  cancel(): void {
    void this.router.navigate(['/admin/users']);
  }
}
