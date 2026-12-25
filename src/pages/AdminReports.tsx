import React, { useState, useEffect } from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { api } from '@/services/api';
import { reporterDisplayName, reportsFromResponse, reportsRequestSucceeded, type Report, type Reportable } from '@/lib/reports';

const mapPolymorphicSnippet = (type: string, reportable: Reportable | null) => {
    if (!reportable) return <span className="text-gray-400 italic">Content deleted</span>;

    const snippet =
        reportable.body ||
        reportable.excerpt ||
        reportable.title ||
        reportable.content ||
        reportable.text ||
        reportable.name ||
        'View content payload';

    return snippet.length > 50 ? `${snippet.substring(0, 50)}...` : snippet;
};

export default function AdminReports() {
    const [reports, setReports] = useState<Report[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchReports = async () => {
        try {
            setLoading(true);
            setError(null);
            const res = await api.get('/reports');
            if (reportsRequestSucceeded(res.data)) {
                setReports(reportsFromResponse(res.data));
            } else {
                setReports([]);
                setError(res.data?.message || 'Failed to fetch reports');
            }
        } catch (err: any) {
            setReports([]);
            const message = err.response?.data?.message || 'Failed to fetch reports';
            setError(message);
            toast.error(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReports();
    }, []);

    const handleResolve = async (id: number, action: 'dismiss' | 'delete_content') => {
        try {
            const res = await api.post(`/reports/${id}/resolve`, { action });
            if (res.data.success) {
                toast.success(`Report successfully ${action === 'dismiss' ? 'dismissed' : 'resolved & content deleted'}`);
                fetchReports();
            }
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to resolve report');
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'pending': return <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">Pending</Badge>;
            case 'reviewed': return <Badge variant="outline" className="text-blue-700">Reviewed</Badge>;
            case 'resolved': return <Badge variant="default" className="bg-green-100 text-green-800">Resolved</Badge>;
            case 'dismissed': return <Badge variant="outline" className="text-gray-500">Dismissed</Badge>;
            default: return <Badge variant="outline">{status}</Badge>;
        }
    };

    const pendingCount = reports.filter(report => report.status === 'pending').length;

    return (
        <div className="container mx-auto py-8">
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-gray-900">Content Moderation</h1>
                    <p className="text-gray-500 mt-1">Review flagged posts, comments, and discussions across the community.</p>
                </div>
                <Button onClick={fetchReports} variant="outline" size="sm">
                    Refresh List
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Recent Reports</CardTitle>
                    <CardDescription>
                        {loading ? 'Loading reports...' : `${pendingCount} reports awaiting review.`}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Reporter</TableHead>
                                    <TableHead className="w-[30%]">Reported Content Snippet</TableHead>
                                    <TableHead>Reason</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-24 text-center">
                                            Loading reports...
                                        </TableCell>
                                    </TableRow>
                                ) : error ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-24 text-center text-red-700" role="alert">
                                            {error}
                                        </TableCell>
                                    </TableRow>
                                ) : !Array.isArray(reports) || reports.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-24 text-center text-gray-500">
                                            No reports found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    reports.map((report) => (
                                        <TableRow key={report.id}>
                                            <TableCell>
                                                <Badge variant="outline" className="capitalize">
                                                    {report.reportable_type?.split('\\').pop() || 'Unknown'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="font-medium">{reporterDisplayName(report.reporter)}</div>
                                                <div className="text-xs text-gray-500">{report.reporter?.email}</div>
                                            </TableCell>
                                            <TableCell className="max-w-xs truncate">
                                                {mapPolymorphicSnippet(report.reportable_type, report.reportable)}
                                            </TableCell>
                                            <TableCell>
                                                <div className="font-medium text-red-600">{report.reason}</div>
                                                {report.notes && (
                                                    <div className="text-xs text-gray-500 truncate max-w-[150px]" title={report.notes}>
                                                        {report.notes}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-gray-500 whitespace-nowrap">
                                                {report.created_at ? formatDistanceToNow(new Date(report.created_at), { addSuffix: true }) : 'Unknown'}
                                            </TableCell>
                                            <TableCell>
                                                {getStatusBadge(report.status)}
                                            </TableCell>
                                            <TableCell className="text-right whitespace-nowrap">
                                                {report.status === 'pending' && (
                                                    <div className="flex justify-end gap-2">
                                                        <Button
                                                            variant="destructive"
                                                            size="sm"
                                                            onClick={() => {
                                                                if (confirm('Are you certain you want to delete this reported content from the database? This cannot be undone.')) {
                                                                    handleResolve(report.id, 'delete_content');
                                                                }
                                                            }}
                                                        >
                                                            Delete Content
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleResolve(report.id, 'dismiss')}
                                                        >
                                                            Dismiss
                                                        </Button>
                                                    </div>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
