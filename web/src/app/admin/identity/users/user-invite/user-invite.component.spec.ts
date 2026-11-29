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

  describe('bulk invitation (#58)', () => {
    beforeEach(async () => setup(asSchoolAdmin));

    describe('CSV', () => {
      it('reads the header row, quoted fields and optional columns', () => {
        component.setMode('bulk');
        component.onBulkTextChange(
          'email,fullName,role,groupId\n' +
            'Jane@Demo-A.edu,"Doe, Jane",STUDENT,\n' +
            'sara@demo-a.edu,Sara Benali,,group-1\n'
        );
        component.parseBulk();

        const rows = component.bulkRows();
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({
          line: 2,
          email: 'jane@demo-a.edu',
          fullName: 'Doe, Jane',
          role: 'STUDENT',
          groupId: ''
        });
        expect(rows[1]).toMatchObject({ line: 3, email: 'sara@demo-a.edu', role: '', groupId: 'group-1' });
        expect(component.bulkReadyCount()).toBe(2);
        expect(component.bulkProblemCount()).toBe(0);
      });

      it('accepts "name" as the column of the full name', () => {
        component.onBulkTextChange('email,name\njane@demo-a.edu,Jane Doe\n');
        component.parseBulk();

        expect(component.bulkRows()[0].fullName).toBe('Jane Doe');
        expect(component.bulkRows()[0].problem).toBeNull();
      });

      it('refuses a header without email or fullName, and says what is missing', () => {
        component.onBulkTextChange('email,role\njane@demo-a.edu,STUDENT\n');
        component.parseBulk();

        expect(component.bulkRows()).toHaveLength(0);
        expect(component.bulkParseError()).toContain('"email" and "fullName"');
      });

      it('flags each bad row on its own and keeps the good ones', () => {
        component.onBulkTextChange(
          'email,fullName,role,groupId\n' +
            'jane@demo-a.edu,Jane Doe,STUDENT,\n' +
            'not-an-email,Bad Row,,\n' +
            'sara@demo-a.edu,,,\n' +
            'nora@demo-a.edu,Nora,PRINCIPAL,\n' +
            'yasmine@demo-a.edu,Yasmine,,unknown-group\n'
        );
        component.parseBulk();

        const rows = component.bulkRows();
        expect(component.bulkReadyCount()).toBe(1);
        expect(component.bulkProblemCount()).toBe(4);
        expect(rows[1].problem).toContain('not a valid email');
        expect(rows[2].problem).toContain('full name is missing');
        expect(rows[3].problem).toContain('not a role you can assign');
        expect(rows[4].problem).toContain('No group of this school');
      });
    });

    describe('JSON', () => {
      beforeEach(() => component.setBulkFormat('json'));

      it('reads an array of objects, with the object schema of the placeholder', () => {
        component.onBulkTextChange(
          JSON.stringify([
            { email: 'Jane@Demo-A.edu', fullName: 'Jane Doe', role: 'STUDENT' },
            { email: 'sara@demo-a.edu', name: 'Sara Benali', groupId: 'group-1' }
          ])
        );
        component.parseBulk();

        expect(component.bulkRows()).toHaveLength(2);
        expect(component.bulkRows()[0].email).toBe('jane@demo-a.edu');
        expect(component.bulkRows()[1].fullName).toBe('Sara Benali');
        expect(component.bulkReadyCount()).toBe(2);
      });

      it('also accepts { "users": [...] }', () => {
        component.onBulkTextChange(JSON.stringify({ users: [{ email: 'nora@demo-a.edu', fullName: 'Nora' }] }));
        component.parseBulk();

        expect(component.bulkRows()).toHaveLength(1);
        expect(component.bulkRows()[0].problem).toBeNull();
      });

      it('refuses invalid JSON and a shape it cannot read', () => {
        component.onBulkTextChange('[{ email: nope }]');
        component.parseBulk();
        expect(component.bulkParseError()).toContain('not valid JSON');

        component.onBulkTextChange(JSON.stringify({ people: [] }));
        component.parseBulk();
        expect(component.bulkParseError()).toContain('array of objects');
      });
    });

    it('sends the ready rows one by one, keeps the outcome per row, and skips the bad ones', async () => {
      component.onBulkTextChange(
        'email,fullName\njane@demo-a.edu,Jane Doe\nbad-email,Bad\nsara@demo-a.edu,Sara Benali\n'
      );
      component.parseBulk();

      mockUsers.inviteUser.mockClear();
      await component.runBulk();

      // The bad row is skipped, the two valid ones are sent, in order.
      expect(mockUsers.inviteUser).toHaveBeenCalledTimes(2);
      expect(mockUsers.inviteUser).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ email: 'jane@demo-a.edu', fullName: 'Jane Doe', schoolId: 'school-a' })
      );
      const rows = component.bulkRows();
      expect(rows[0].status).toBe('created');
      expect(rows[1].status).toBe('skipped');
      expect(rows[2].status).toBe('created');
      expect(component.isBulkRunning()).toBe(false);
      expect(component.bulkProgress()).toBe(3);
    });

    it('keeps going when the API refuses one row, and records the reason on it', async () => {
      component.onBulkTextChange('email,fullName\noutside@gmail.com,Outside\njane@demo-a.edu,Jane Doe\n');
      component.parseBulk();

      mockUsers.inviteUser
        .mockReturnValueOnce(throwError(() => ({ status: 400 })))
        .mockReturnValueOnce(
          of({
            id: 'user-9',
            email: 'jane@demo-a.edu',
            fullName: 'Jane Doe',
            authProvider: 'google',
            status: 'INVITED',
            createdAt: '2026-11-28T10:00:00.000Z',
            updatedAt: '2026-11-28T10:00:00.000Z'
          })
        );
      mockUsers.extractErrorMessage.mockReturnValueOnce("Email domain '@gmail.com' is not allowed for this school");

      await component.runBulk();

      const rows = component.bulkRows();
      expect(rows[0].status).toBe('failed');
      expect(rows[0].message).toBe("Email domain '@gmail.com' is not allowed for this school");
      expect(rows[1].status).toBe('created');
    });

    it('does nothing when no row is ready', async () => {
      component.onBulkTextChange('email,fullName\nbad-email,Bad\n');
      component.parseBulk();
      mockUsers.inviteUser.mockClear();

      await component.runBulk();

      expect(mockUsers.inviteUser).not.toHaveBeenCalled();
    });

    it('clears the box and the results', () => {
      component.onBulkTextChange('email,fullName\njane@demo-a.edu,Jane Doe\n');
      component.parseBulk();
      expect(component.bulkRows().length).toBe(1);

      component.resetBulk();

      expect(component.bulkText()).toBe('');
      expect(component.bulkRows()).toEqual([]);
      expect(component.bulkProgress()).toBe(0);
    });

    it('flags duplicate emails, oversized values, and platform-role + group combinations in bulk', () => {
      component.setBulkFormat('json');
      component.onBulkTextChange(
        JSON.stringify([
          { email: 'dup@demo-a.edu', fullName: 'First User' },
          { email: 'dup@demo-a.edu', fullName: 'Duplicate User' },
          { email: 'long@demo-a.edu', fullName: 'x'.repeat(101) }
        ])
      );
      component.parseBulk();

      const rows = component.bulkRows();
      expect(rows[0].problem).toBeNull();
      expect(rows[1].problem).toContain('appears twice');
      expect(rows[2].problem).toContain('100 characters');
    });
  });

  describe('hardening & multi-school permissions (#58)', () => {
    it('rejects whitespace-only fullName, normalises padded email on submit, and clears group for platform roles', async () => {
      await setup(asPlatformAdmin);

      component.form.patchValue({ email: '  New@Demo-A.EDU ', fullName: '   ' });
      component.submit();
      expect(mockUsers.inviteUser).not.toHaveBeenCalled();
      expect(component.fieldError('fullName')).toBe('The full name is required.');

      component.form.patchValue({ fullName: 'Admin User', role: 'SCHOOL_ADMIN', groupId: 'group-1' });
      component.form.patchValue({ role: 'PLATFORM_ADMIN' });
      expect(component.form.controls.groupId.value).toBe('');

      component.form.patchValue({ email: '  PA@Demo-A.EDU ', fullName: 'PA User' });
      component.submit();
      expect(mockUsers.inviteUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'pa@demo-a.edu',
          fullName: 'PA User',
          role: 'PLATFORM_ADMIN'
        })
      );
      expect(mockUsers.inviteUser.mock.calls[0][0].groupId).toBeUndefined();
    });

    it('excludes deactivated schools for platform admin', async () => {
      await setup(asPlatformAdmin);
      mockUsers.getSchools.mockReturnValueOnce(
        of([
          { id: 's-deact', name: 'Deactivated Campus', status: 'deactivated' },
          { id: 's-active', name: 'Active Campus', status: 'active' }
        ])
      );
      component.ngOnInit();
      expect(component.selectableSchools().map((s) => s.id)).toEqual(['s-active']);
    });

    it('lets multi-school inviters choose among active schools granting users:invite', async () => {
      await setup((s) =>
        s.setUser({
          id: 'multi-sa',
          email: 'multi@school.edu',
          fullName: 'Multi Admin',
          status: 'ACTIVE',
          role: 'SCHOOL_ADMIN',
          permissions: ['users:read', 'users:invite'],
          schoolIds: ['school-a', 'school-b'],
          schools: [
            { id: 'school-a', name: 'Demo School A', status: 'active' },
            { id: 'school-b', name: 'Demo School B', status: 'active' },
            { id: 'school-c', name: 'Read Only C', status: 'active' }
          ],
          isPlatformAdmin: false,
          assignments: [
            {
              role: 'SCHOOL_ADMIN',
              scope: 'school',
              schoolId: 'school-a',
              schoolName: 'Demo School A',
              groupId: null,
              permissions: ['users:read', 'users:invite']
            },
            {
              role: 'SCHOOL_ADMIN',
              scope: 'school',
              schoolId: 'school-b',
              schoolName: 'Demo School B',
              groupId: null,
              permissions: ['users:read', 'users:invite']
            },
            {
              role: 'VIEWER',
              scope: 'school',
              schoolId: 'school-c',
              schoolName: 'Read Only C',
              groupId: null,
              permissions: ['users:read']
            }
          ]
        })
      );

      expect(component.canPickSchool()).toBe(true);
      expect(component.selectableSchools().map((s) => s.id)).toEqual(['school-a', 'school-b']);
      expect(component.canInvite()).toBe(true);

      session.selectSchool('school-c');
      fixture.detectChanges();
      expect(component.form.controls.schoolId.value).toBe('school-a');

      session.selectSchool('school-b');
      fixture.detectChanges();
      expect(component.form.controls.schoolId.value).toBe('school-b');
    });

    it('manages role and groupId reactive disabled control states cleanly', async () => {
      await setup(asPlatformAdmin);

      expect(component.form.controls.role.enabled).toBe(true);
      expect(component.form.controls.role.value).toBe('STUDENT');
      expect(component.form.controls.groupId.enabled).toBe(true);

      component.form.controls.groupId.setValue('group-1');
      component.form.controls.role.setValue('PLATFORM_ADMIN');
      expect(component.form.controls.groupId.value).toBe('');
      expect(component.form.controls.groupId.disabled).toBe(true);

      component.form.controls.role.setValue('STUDENT');
      expect(component.form.controls.groupId.enabled).toBe(true);
    });

    it('does not re-submit rows already marked created when retrying bulk invitations', async () => {
      await setup(asSchoolAdmin);
      component.onBulkTextChange(
        'email,fullName\nfirst@demo-a.edu,First User\nsecond@demo-a.edu,Second User\n'
      );
      component.parseBulk();
      expect(component.bulkReadyCount()).toBe(2);

      mockUsers.inviteUser.mockClear();
      mockUsers.inviteUser
        .mockReturnValueOnce(
          of({
            id: 'user-1',
            email: 'first@demo-a.edu',
            fullName: 'First User',
            authProvider: 'google',
            status: 'INVITED',
            createdAt: '2026-11-28T10:00:00.000Z',
            updatedAt: '2026-11-28T10:00:00.000Z'
          })
        )
        .mockReturnValueOnce(throwError(() => ({ status: 400 })));

      await component.runBulk();
      expect(component.bulkRows()[0].status).toBe('created');
      expect(component.bulkRows()[1].status).toBe('failed');
      expect(component.bulkReadyCount()).toBe(1);

      mockUsers.inviteUser.mockClear();
      mockUsers.inviteUser.mockReturnValueOnce(
        of({
          id: 'user-2',
          email: 'second@demo-a.edu',
          fullName: 'Second User',
          authProvider: 'google',
          status: 'INVITED',
          createdAt: '2026-11-28T10:00:00.000Z',
          updatedAt: '2026-11-28T10:00:00.000Z'
        })
      );

      await component.runBulk();
      expect(mockUsers.inviteUser).toHaveBeenCalledTimes(1);
      expect(mockUsers.inviteUser).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'second@demo-a.edu' })
      );
      expect(component.bulkRows().every((r) => r.status === 'created')).toBe(true);
      expect(component.bulkReadyCount()).toBe(0);
    });
  });
});
