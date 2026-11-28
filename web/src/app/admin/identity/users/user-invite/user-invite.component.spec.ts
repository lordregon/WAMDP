import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AssignmentService } from '../../assignments/services/assignment.service';
import { PortalSessionService } from '../../services/portal-session.service';
import { UserManagementService } from '../services/user-management.service';
import { UserInviteComponent } from './user-invite.component';

describe('UserInviteComponent (#58)', () => {
  let fixture: ComponentFixture<UserInviteComponent>;
  let component: UserInviteComponent;
  let mockUsers: any;
  let mockAssignments: any;
  let session: PortalSessionService;
  let router: Router;

  const setup = async (prepare?: (session: PortalSessionService) => void) => {
    localStorage.clear();
    mockUsers = {
      getSchools: vi.fn().mockReturnValue(of([{ id: 'school-a', name: 'Demo School A' }])),
      getAssignableRoles: vi.fn().mockReturnValue(
        of([
          { id: 'r-pa', name: 'PLATFORM_ADMIN', scope: 'platform', level: 3 },
          { id: 'r-sa', name: 'SCHOOL_ADMIN', scope: 'school', level: 2 },
          { id: 'r-stu', name: 'STUDENT', scope: 'group', level: 1 }
        ])
      ),
      inviteUser: vi.fn().mockReturnValue(
        of({
          id: 'user-1',
          email: 'jane@demo-a.edu',
          fullName: 'Jane Doe',
          authProvider: 'google',
          status: 'INVITED',
          createdAt: '2026-11-28T10:00:00.000Z',
          updatedAt: '2026-11-28T10:00:00.000Z'
        })
      ),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };
    mockAssignments = {
      getGroups: vi.fn().mockReturnValue(of([{ id: 'group-1', schoolId: 'school-a', name: 'Class 4-A', type: 'class' }]))
    };

    await TestBed.configureTestingModule({
      imports: [UserInviteComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: UserManagementService, useValue: mockUsers },
        { provide: AssignmentService, useValue: mockAssignments }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    prepare?.(session);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(UserInviteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const asSchoolAdmin = () =>
    session.setUser({
      id: 'sa-1',
      email: 'admin@demo-a.edu',
      fullName: 'School Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['users:read', 'users:invite', 'users:assign_role'],
      schoolIds: ['school-a'],
      schools: [{ id: 'school-a', name: 'Demo School A' }],
      isPlatformAdmin: false,
      assignments: [
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-a',
          schoolName: 'Demo School A',
          groupId: null,
          permissions: ['users:read', 'users:invite', 'users:assign_role']
        }
      ]
    });

  const asPlatformAdmin = () =>
    session.setUser({
      id: 'pa-1',
      email: 'admin@wamdp.platform',
      fullName: 'Platform Admin',
      status: 'ACTIVE',
      role: 'PLATFORM_ADMIN',
      permissions: ['users:read', 'users:invite', 'users:assign_role'],
      schoolIds: [],
      isPlatformAdmin: true,
      assignments: []
    });

  describe('as a school admin', () => {
    beforeEach(async () => setup(asSchoolAdmin));

    it('pins the school, loads its roles and does not offer a platform role', () => {
      expect(component.canPickSchool()).toBe(false);
      expect(component.fixedSchoolName()).toBe('Demo School A');
      expect(component.form.controls.schoolId.value).toBe('school-a');
      expect(mockUsers.getAssignableRoles).toHaveBeenCalledWith('school-a');
      expect(component.assignableRoles().map((role: { name: string }) => role.name)).toEqual([
        'SCHOOL_ADMIN',
        'STUDENT'
      ]);
      expect(component.assignableRoles().some((role: { scope: string }) => role.scope === 'platform')).toBe(false);
    });

    it('loads the groups of the school for the optional group', () => {
      expect(mockAssignments.getGroups).toHaveBeenCalledWith('school-a');
      expect(component.groups().map((group: { name: string }) => group.name)).toEqual(['Class 4-A']);
    });

    it('refuses an empty email and an invalid email with clear messages', () => {
      component.submit();
      expect(mockUsers.inviteUser).not.toHaveBeenCalled();
      expect(component.fieldError('email')).toBe('The email address is required.');

      component.form.patchValue({ email: 'not-an-email', fullName: 'Jane Doe' });
      component.form.controls.email.markAsTouched();
      component.submit();
      expect(mockUsers.inviteUser).not.toHaveBeenCalled();
      expect(component.fieldError('email')).toContain('valid email');
    });

    it('invites the user with the school, role and optional group, then shows the invitation summary', () => {
      component.form.patchValue({
        // Case is normalised before the API call; a padded address is refused by the email validator.
        email: 'Jane@Demo-A.edu',
        fullName: '  Jane Doe  ',
        role: 'STUDENT',
        groupId: 'group-1'
      });

      component.submit();

      expect(mockUsers.inviteUser).toHaveBeenCalledWith({
        email: 'jane@demo-a.edu',
        fullName: 'Jane Doe',
        schoolId: 'school-a',
        role: 'STUDENT',
        groupId: 'group-1'
      });
      // The invitation stays on the page as the confirmation the email will carry (mail is not wired yet).
      expect(component.invitation()).toMatchObject({
        fullName: 'Jane Doe',
        email: 'jane@demo-a.edu',
        role: 'STUDENT',
        schoolName: 'Demo School A',
        groupName: 'Class 4-A',
        setupLink: null
      });
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('gives an invited administrator a copyable setup link, since Google sign-in is refused for admins', () => {
      component.form.patchValue({ email: 'admin2@demo-a.edu', fullName: 'Second Admin', role: 'SCHOOL_ADMIN' });
      mockUsers.inviteUser.mockReturnValueOnce(
        of({
          id: 'user-2',
          email: 'admin2@demo-a.edu',
          fullName: 'Second Admin',
          authProvider: 'local',
          status: 'INVITED',
          setupToken: 'abc123',
          setupTokenExpiresAt: '2026-11-29T10:00:00.000Z',
          createdAt: '2026-11-28T10:00:00.000Z',
          updatedAt: '2026-11-28T10:00:00.000Z'
        })
      );

      component.submit();

      const link = component.invitation()?.setupLink ?? '';
      expect(link).toContain('/admin/set-first-password/abc123');
      expect(component.invitation()?.expiresAt).toBe('2026-11-29T10:00:00.000Z');
    });

    it('starts a fresh invitation after one was sent', () => {
      component.form.patchValue({ email: 'jane@demo-a.edu', fullName: 'Jane Doe' });
      component.submit();
      expect(component.invitation()).not.toBeNull();

      component.inviteAnother();

      expect(component.invitation()).toBeNull();
      expect(component.form.controls.email.value).toBe('');
      expect(component.form.controls.fullName.value).toBe('');
      // The school stays, so inviting several people into the same school is quick.
      expect(component.form.controls.schoolId.value).toBe('school-a');
    });

    it('omits the group when none was chosen', () => {
      component.form.patchValue({ email: 'jane@demo-a.edu', fullName: 'Jane Doe', groupId: '' });

      component.submit();

      expect(mockUsers.inviteUser).toHaveBeenCalledWith(
        expect.not.objectContaining({ groupId: expect.anything() })
      );
      expect(component.invitation()?.groupName).toBeNull();
    });

    it('shows the backend domain refusal on the email field', () => {
      component.form.patchValue({ email: 'someone@gmail.com', fullName: 'Someone' });
      mockUsers.inviteUser.mockReturnValueOnce(throwError(() => ({ status: 400 })));
      mockUsers.extractErrorMessage.mockReturnValueOnce("Email domain '@gmail.com' is not allowed for this school");

      component.submit();

      expect(component.fieldError('email')).toBe("Email domain '@gmail.com' is not allowed for this school");
      expect(component.submitError()).toBe('');
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.isSaving()).toBe(false);
    });

    it('shows a duplicate address (409) as a summary message', () => {
      component.form.patchValue({ email: 'jane@demo-a.edu', fullName: 'Jane Doe' });
      mockUsers.inviteUser.mockReturnValueOnce(throwError(() => ({ status: 409 })));
      mockUsers.extractErrorMessage.mockReturnValueOnce("User with email 'jane@demo-a.edu' already exists");

      component.submit();

      expect(component.submitError()).toBe("User with email 'jane@demo-a.edu' already exists");
      expect(component.emailError()).toBe('');
    });
  });

  describe('as a platform admin', () => {
    beforeEach(async () => setup(asPlatformAdmin));

    it('lets the platform admin pick the school and offers every role', () => {
      expect(component.canPickSchool()).toBe(true);
      expect(component.schools().map((school: { id: string }) => school.id)).toEqual(['school-a']);
      expect(component.assignableRoles().map((role: { name: string }) => role.name)).toEqual([
        'PLATFORM_ADMIN',
        'SCHOOL_ADMIN',
        'STUDENT'
      ]);
    });

    it('reloads the roles and groups of the school that was picked, and clears the group', () => {
      component.form.controls.groupId.setValue('group-1');
      component.onSchoolChange('school-b');

      expect(component.form.controls.schoolId.value).toBe('school-b');
      expect(component.form.controls.groupId.value).toBe('');
      expect(mockUsers.getAssignableRoles).toHaveBeenCalledWith('school-b');
      expect(mockAssignments.getGroups).toHaveBeenCalledWith('school-b');
    });
  });
});
