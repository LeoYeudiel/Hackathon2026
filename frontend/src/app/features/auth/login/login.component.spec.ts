import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render email, password, forgot-password link and register link', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#login-email')).toBeTruthy();
    expect(compiled.querySelector('#login-password')).toBeTruthy();

    const links = Array.from(compiled.querySelectorAll('a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/auth/forgot-password');
    expect(links).toContain('/auth/register');
  });

  it('should mark form invalid when email or password are invalid', () => {
    component.form.setValue({
      email: 'correo-invalido',
      password: '123',
      rememberMe: false,
    });
    component.onSubmit();
    fixture.detectChanges();

    expect(component.form.invalid).toBeTrue();
    expect(component.hasError('email')).toBeTrue();
    expect(component.hasError('password')).toBeTrue();
  });
});
