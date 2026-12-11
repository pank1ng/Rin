import {useEffect} from "react";
import {setCookie} from "typescript-cookie";
import {useLocation, useSearch} from "wouter";
import { LOGIN_RETURN_KEY } from '../components/basement/basement_login';

export function CallbackPage() {
    const query = useSearch();
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token') || new URLSearchParams(query).get('token');
    const [, setLocation] = useLocation();
    useEffect(() => {
        if (token) {
            window.history.replaceState(window.history.state, '', '/callback');
            setCookie('token', token, { expires: 7, path: '/', sameSite: 'Lax', secure: window.location.protocol === 'https:' })
            let target = '/?room=lab';
            try {
                const saved = sessionStorage.getItem(LOGIN_RETURN_KEY);
                if (saved === '/machine' || saved === '/?room=lab') target = saved;
                sessionStorage.removeItem(LOGIN_RETURN_KEY);
            } catch { /* default to the arcade */ }
            setLocation(target, { replace: true });
        }
    }, [setLocation, token]);
    return (<>
        <div className="w-screen h-screen flex justify-center items-center" style={{background:'#070301',color:'#ff995b',fontFamily:'monospace'}}>
            <div className="text-center p-4">
                <p>
                    {token ? 'SOY-VERSE :: VERIFYING GITHUB SESSION…' : '登录回调缺少凭证，请返回街机重试。'}
                </p>
                {!token && <a href="/?room=lab">← BACK TO LAB</a>}
            </div>
        </div>
    </>)
}
